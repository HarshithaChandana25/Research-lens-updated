import json
import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from analysis_manager import list_analyses
from gemini_service import (
    GeminiAnalysisError,
    GeminiAuthenticationError,
    GeminiOutputError,
    GeminiUnavailableError,
    generate_json_with_gemini,
)
from paper_manager import get_user_papers
from rate_limiter import rate_limit
from supabase_client import (
    AuthenticatedUser,
    get_current_user,
    get_user_client,
    handle_service_error,
    validate_uuid,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["AI Research Intelligence"])


class CompareAnalyzeRequest(BaseModel):
    paper_ids: list[str] = Field(min_length=2, max_length=5)


class GapAnalysisRequest(BaseModel):
    paper_ids: list[str] | None = Field(default=None, max_length=25)


class LiteratureReviewRequest(BaseModel):
    paper_ids: list[str] = Field(min_length=1, max_length=20)
    topic: str = Field(default="", max_length=300)
    style: str = Field(default="thematic", max_length=50)


class SessionPaperContext(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    text: str = Field(min_length=1, max_length=60_000)


class AssistantChatMessage(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=10_000)


class AssistantChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    paper_ids: list[str] | None = Field(default=None, max_length=20)
    session_papers: list[SessionPaperContext] = Field(default_factory=list, max_length=5)
    history: list[AssistantChatMessage] = Field(default_factory=list, max_length=10)

    @field_validator("question")
    @classmethod
    def validate_question(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Question cannot be blank.")
        return stripped


def _handle_gemini_or_service_error(error: Exception) -> HTTPException:
    if isinstance(error, (GeminiUnavailableError, GeminiAuthenticationError, GeminiOutputError)):
        return HTTPException(status_code=502, detail=str(error))
    if isinstance(error, GeminiAnalysisError):
        return HTTPException(status_code=502, detail="AI processing failed. Please try again later.")
    return handle_service_error(error)


def _build_paper_context_bundle(
    user_id: str,
    client: Any,
    paper_ids: list[str] | None = None,
) -> list[dict[str, Any]]:
    papers = get_user_papers(user_id, client=client)
    analyses = list_analyses(user_id, client=client)
    analysis_by_paper = {}
    for analysis in analyses:
        pid = analysis.get("paper_id")
        if pid and pid not in analysis_by_paper:
            analysis_by_paper[pid] = analysis

    if paper_ids:
        valid_ids = [validate_uuid(pid, "paper_id") for pid in paper_ids]
        papers_by_id = {p["id"]: p for p in papers}
        selected = [papers_by_id[pid] for pid in valid_ids if pid in papers_by_id]
    else:
        selected = papers

    bundle = []
    for paper in selected:
        analysis = analysis_by_paper.get(paper["id"]) or {}
        bundle.append({
            "paper_id": paper["id"],
            "title": paper.get("title"),
            "authors": paper.get("authors") or [],
            "publication_year": paper.get("publication_year"),
            "journal": paper.get("journal"),
            "doi": paper.get("doi"),
            "abstract": analysis.get("abstract") or paper.get("abstract") or "Unable to Assess",
            "research_problem": analysis.get("research_problem") or "Unable to Assess",
            "research_objectives": analysis.get("research_objectives") or analysis.get("objectives") or "Unable to Assess",
            "methodology": analysis.get("methodology") or "Unable to Assess",
            "algorithms_models": analysis.get("algorithms_models") or analysis.get("algorithms") or "Unable to Assess",
            "dataset": analysis.get("dataset") or analysis.get("datasets") or "Unable to Assess",
            "experimental_setup": analysis.get("experimental_setup") or "Unable to Assess",
            "evaluation_metrics": analysis.get("evaluation_metrics") or "Unable to Assess",
            "results_findings": analysis.get("results_findings") or analysis.get("results") or "Unable to Assess",
            "limitations": analysis.get("limitations") or "Unable to Assess",
            "future_scope": analysis.get("future_scope") or analysis.get("future_work") or "Unable to Assess",
            "paper_summary": analysis.get("paper_summary") or "Unable to Assess",
            "has_saved_analysis": bool(analysis),
        })
    return bundle


@router.post("/comparisons/analyze", dependencies=[Depends(rate_limit("intelligence", default_limit=20))])
def analyze_paper_comparison(
    payload: CompareAnalyzeRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        bundle = _build_paper_context_bundle(current_user.id, client, payload.paper_ids)
        if len(bundle) < 2:
            raise ValueError("Select at least 2 saved papers in your library to compare.")

        prompt = f"""Return exactly ONE valid JSON object (no Markdown, no code fences).
You are comparing {len(bundle)} academic research papers strictly from the supplied records below.
NEVER fabricate missing information. If a paper lacks an analysis field or reports "Unable to Assess", explicitly note that it is not reported / not yet analyzed.

Return JSON with keys:
- similarities: string summarizing concrete shared problems, methods, datasets, or metrics across these papers
- differences: string summarizing concrete methodological, algorithmic, dataset, or outcome differences
- missing_information: string listing dimensions or details not reported or not yet analyzed across the selected papers
- key_takeaways: array of 2-5 concise strings comparing the papers

SUPPLIED PAPER RECORDS:
{json.dumps(bundle, ensure_ascii=False)}
"""
        ai_result = generate_json_with_gemini(prompt, stage="comparison")
        return {
            "message": "AI comparison completed.",
            "paper_count": len(bundle),
            "similarities": str(ai_result.get("similarities") or ""),
            "differences": str(ai_result.get("differences") or ""),
            "missing_information": str(ai_result.get("missing_information") or ""),
            "key_takeaways": ai_result.get("key_takeaways") if isinstance(ai_result.get("key_takeaways"), list) else [],
            "disclaimer": "AI-generated comparison based strictly on your saved paper metadata and analyses.",
        }
    except Exception as error:
        raise _handle_gemini_or_service_error(error) from None


@router.post("/gaps", dependencies=[Depends(rate_limit("intelligence", default_limit=20))])
def analyze_research_gaps(
    payload: GapAnalysisRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        bundle = _build_paper_context_bundle(current_user.id, client, payload.paper_ids)
        if not bundle:
            raise ValueError("Save and analyze at least one paper in your library before identifying research gaps.")

        prompt = f"""Return exactly ONE valid JSON object (no Markdown, no code fences).
You are assisting a researcher in identifying potential research gaps strictly from the supplied saved papers and analyses below.
Clearly distinguish observed limitations/missing data from AI-generated hypotheses. Do NOT present suggestions as proven scientific conclusions and NEVER invent papers or datasets.

Return JSON with keys:
- underexplored_topics: array of objects {{ "topic": string, "rationale": string, "supporting_papers": [string] }}
- methodological_limitations: array of objects {{ "limitation": string, "affected_papers": [string] }}
- dataset_limitations: array of objects {{ "limitation": string, "affected_papers": [string] }}
- conflicting_findings: array of objects {{ "finding": string, "papers_involved": [string] }}
- missing_research_areas: array of strings
- future_directions: array of objects {{ "direction": string, "rationale": string }}

SUPPLIED PAPER RECORDS:
{json.dumps(bundle, ensure_ascii=False)}
"""
        ai_result = generate_json_with_gemini(prompt, stage="gap_finder")
        return {
            "message": "Research gap analysis generated.",
            "papers_analyzed": len(bundle),
            "is_ai_generated": True,
            "disclaimer": "AI-generated research gap suggestions grounded in your library records. Verify empirically before citing as established fact.",
            "underexplored_topics": ai_result.get("underexplored_topics") if isinstance(ai_result.get("underexplored_topics"), list) else [],
            "methodological_limitations": ai_result.get("methodological_limitations") if isinstance(ai_result.get("methodological_limitations"), list) else [],
            "dataset_limitations": ai_result.get("dataset_limitations") if isinstance(ai_result.get("dataset_limitations"), list) else [],
            "conflicting_findings": ai_result.get("conflicting_findings") if isinstance(ai_result.get("conflicting_findings"), list) else [],
            "missing_research_areas": ai_result.get("missing_research_areas") if isinstance(ai_result.get("missing_research_areas"), list) else [],
            "future_directions": ai_result.get("future_directions") if isinstance(ai_result.get("future_directions"), list) else [],
        }
    except Exception as error:
        raise _handle_gemini_or_service_error(error) from None


@router.post("/literature-review", dependencies=[Depends(rate_limit("intelligence", default_limit=15))])
def generate_literature_review(
    payload: LiteratureReviewRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        bundle = _build_paper_context_bundle(current_user.id, client, payload.paper_ids)
        if not bundle:
            raise ValueError("Select at least one saved paper to generate a literature review.")

        prompt = f"""Return exactly ONE valid JSON object (no Markdown, no code fences).
Generate a structured academic literature review draft strictly from the supplied paper records.
Topic focus: {payload.topic.strip() or 'General synthesis of selected papers'}
Organization style: {payload.style.strip() or 'thematic'}

STRICT GROUNDING RULES:
1. Separate extracted facts from AI synthesis.
2. Never invent citations, metrics, datasets, or conclusions not present in the supplied papers.
3. Note explicitly whenever a paper has not yet been analyzed in full.

Return JSON with keys:
- title: string
- extracted_findings_by_paper: array of objects {{ "title": string, "year": integer|null, "reported_problem": string, "reported_methodology": string, "reported_results": string, "reported_limitations": string }}
- thematic_synthesis: string (AI-generated cross-paper synthesis paragraph(s))
- methodological_comparison: string (AI-generated comparison of methods and datasets)
- open_challenges: array of strings
- conclusion: string

SUPPLIED PAPER RECORDS:
{json.dumps(bundle, ensure_ascii=False)}
"""
        ai_result = generate_json_with_gemini(prompt, stage="literature_review")
        return {
            "message": "Literature review draft generated.",
            "paper_count": len(bundle),
            "is_ai_generated": True,
            "disclaimer": "Extracted findings come directly from your saved paper records; synthesis sections are AI-generated drafts for review.",
            "review": {
                "title": str(ai_result.get("title") or "Literature Review Draft"),
                "extracted_findings_by_paper": ai_result.get("extracted_findings_by_paper") if isinstance(ai_result.get("extracted_findings_by_paper"), list) else [],
                "thematic_synthesis": str(ai_result.get("thematic_synthesis") or ""),
                "methodological_comparison": str(ai_result.get("methodological_comparison") or ""),
                "open_challenges": ai_result.get("open_challenges") if isinstance(ai_result.get("open_challenges"), list) else [],
                "conclusion": str(ai_result.get("conclusion") or ""),
            },
        }
    except Exception as error:
        raise _handle_gemini_or_service_error(error) from None


@router.post("/assistant/chat", dependencies=[Depends(rate_limit("intelligence", default_limit=25))])
def research_assistant_chat(
    payload: AssistantChatRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        bundle = _build_paper_context_bundle(current_user.id, client, payload.paper_ids)
        session_docs = [
            {
                "title": doc.title,
                "source": "Current Session PDF Extraction",
                "excerpt": doc.text[:25_000],
            }
            for doc in payload.session_papers
        ]

        if not bundle and not session_docs:
            return {
                "answer": "You do not have any saved papers or extracted PDFs loaded yet. Upload a PDF or save papers to your library so I can answer questions grounded in your research.",
                "citations": [],
                "grounded": False,
                "papers_consulted": 0,
            }

        history_lines = [
            {"role": msg.role, "content": msg.content}
            for msg in payload.history[-6:]
        ]

        prompt = f"""Return exactly ONE valid JSON object (no Markdown, no code fences).
You are the ResearchLens AI Research Assistant. Answer the user's question using ONLY the supplied research papers, analyses, and session PDF excerpts.
NEVER fabricate facts, numbers, citations, or claims. If the supplied papers do not contain enough information to answer, clearly state what is missing.

Return JSON with keys:
- answer: string (clear, well-structured answer grounded in the papers)
- citations: array of objects {{ "paper_title": string, "evidence_summary": string }}
- grounded: boolean (true if supported by the supplied papers, false if insufficient information)

RECENT CONVERSATION:
{json.dumps(history_lines, ensure_ascii=False)}

USER QUESTION:
{payload.question}

SAVED PAPERS & ANALYSES:
{json.dumps(bundle, ensure_ascii=False)}

SESSION EXTRACTED PDFS:
{json.dumps(session_docs, ensure_ascii=False)}
"""
        ai_result = generate_json_with_gemini(prompt, stage="assistant_chat")
        return {
            "answer": str(ai_result.get("answer") or "Unable to answer from the provided papers."),
            "citations": ai_result.get("citations") if isinstance(ai_result.get("citations"), list) else [],
            "grounded": bool(ai_result.get("grounded", True)),
            "papers_consulted": len(bundle) + len(session_docs),
        }
    except Exception as error:
        raise _handle_gemini_or_service_error(error) from None
