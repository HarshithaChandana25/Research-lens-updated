from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, Field, field_validator

from academic_discovery import lookup_paper_citations, search_academic_papers
from csv_export import generate_user_papers_csv
from duplicate_detector import check_duplicate_paper
from rate_limiter import rate_limit
from paper_manager import (
    create_and_save_paper,
    delete_saved_paper,
    delete_user_paper,
    get_user_paper,
    get_user_papers,
    save_paper,
    view_saved_papers,
)
from supabase_client import (
    AuthenticatedUser,
    get_current_user,
    get_user_client,
    handle_service_error,
    validate_uuid,
)

router = APIRouter(prefix="/api/papers", tags=["Papers & Library"])


class PaperCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    abstract: str | None = Field(default=None, max_length=50_000)
    authors: list[str] = Field(default_factory=list)
    doi: str | None = Field(default=None, max_length=255)
    publication_year: int | None = Field(default=None, ge=1800, le=2100)
    journal: str | None = Field(default=None, max_length=300)
    paper_url: str | None = Field(default=None, max_length=1000)

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Paper title cannot be blank.")
        return stripped

    @field_validator("authors")
    @classmethod
    def validate_authors(cls, value: list[str]) -> list[str]:
        return [author.strip() for author in value if isinstance(author, str) and author.strip()]


class DuplicateCheckRequest(BaseModel):
    title: str = Field(default="", max_length=500)
    doi: str | None = Field(default=None, max_length=255)


class PaperRecord(BaseModel):
    id: str
    title: str
    abstract: str | None = None
    authors: list[str] | str | None = None
    doi: str | None = None
    publication_year: int | None = None
    journal: str | None = None
    paper_url: str | None = None
    created_at: str | None = None
    saved_at: str | None = None


class PaperResponse(BaseModel):
    message: str
    paper: PaperRecord


class PaperListResponse(BaseModel):
    papers: list[PaperRecord]
    total: int


class SavedPapersResponse(BaseModel):
    saved_papers: list[dict[str, Any]]
    total: int


class DuplicateCheckResponse(BaseModel):
    is_duplicate: bool
    matches: list[PaperRecord]


@router.post("/", response_model=PaperResponse, status_code=status.HTTP_201_CREATED)
def create_paper(
    payload: PaperCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        paper = create_and_save_paper(
            current_user.id,
            title=payload.title,
            abstract=payload.abstract,
            authors=payload.authors,
            doi=payload.doi,
            publication_year=payload.publication_year,
            journal=payload.journal,
            paper_url=payload.paper_url,
            client=client,
        )
        return PaperResponse(
            message="Research paper created and saved successfully.",
            paper=PaperRecord(**paper),
        )
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/", response_model=PaperListResponse)
def list_papers(
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        papers = get_user_papers(current_user.id, client=client)
        return PaperListResponse(
            papers=[PaperRecord(**paper) for paper in papers],
            total=len(papers),
        )
    except Exception as error:
        raise handle_service_error(error) from None



@router.get("/discover", response_model=PaperListResponse)
def discover_papers(
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        response = (
            client.table("papers")
            .select("*")
            .order("created_at", desc=True)
            .execute()
        )
        papers = response.data or []
        return PaperListResponse(
            papers=[PaperRecord(**paper) for paper in papers],
            total=len(papers),
        )
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/discover/search", dependencies=[Depends(rate_limit("discovery", default_limit=45))])
def discover_academic_search(
    q: str = Query(..., min_length=1, max_length=300),
    limit: int = Query(default=12, ge=1, le=25),
    source: str = Query(default="all"),
    year_from: int | None = Query(default=None, ge=1800, le=2100),
    year_to: int | None = Query(default=None, ge=1800, le=2100),
    author: str | None = Query(default=None, max_length=150),
):
    try:
        return search_academic_papers(
            q,
            limit=limit,
            source=source,
            year_from=year_from,
            year_to=year_to,
            author=author,
        )
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/citations/lookup", dependencies=[Depends(rate_limit("discovery", default_limit=45))])
def lookup_citations_by_metadata(
    title: str = Query(default="", max_length=500),
    doi: str | None = Query(default=None, max_length=255),
):
    try:
        return lookup_paper_citations(title=title, doi=doi)
    except Exception as error:
        raise handle_service_error(error) from None
@router.get("/saved", response_model=SavedPapersResponse)
def list_saved_papers(
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        saved = view_saved_papers(current_user.id, client=client)
        return SavedPapersResponse(saved_papers=saved, total=len(saved))
    except Exception as error:
        raise handle_service_error(error) from None


@router.post("/check-duplicate", response_model=DuplicateCheckResponse)
def check_duplicate(
    payload: DuplicateCheckRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        matches = check_duplicate_paper(
            payload.title,
            payload.doi,
            user_id=current_user.id,
            client=client,
        )
        return DuplicateCheckResponse(
            is_duplicate=bool(matches),
            matches=[PaperRecord(**paper) for paper in matches],
        )
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/export/csv")
def export_papers_csv(
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        csv_content = generate_user_papers_csv(current_user.id, client=client)
        return Response(
            content=csv_content,
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": 'attachment; filename="research_papers.csv"'
            },
        )
    except Exception as error:
        raise handle_service_error(error) from None


@router.post("/{paper_id}/save", status_code=status.HTTP_201_CREATED)
def bookmark_paper(
    paper_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_paper_id = validate_uuid(paper_id, "paper_id")
    try:
        rows = save_paper(current_user.id, valid_paper_id, client=client)
        return {
            "message": "Paper saved successfully.",
            "saved_paper": rows[0] if rows else {"user_id": current_user.id, "paper_id": valid_paper_id},
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.delete("/{paper_id}/save")
def unbookmark_paper(
    paper_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_paper_id = validate_uuid(paper_id, "paper_id")
    try:
        delete_saved_paper(current_user.id, valid_paper_id, client=client)
        return {
            "message": "Paper removed from saved list.",
            "paper_id": valid_paper_id,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/{paper_id}/citations", dependencies=[Depends(rate_limit("discovery", default_limit=45))])
def get_user_paper_citations(
    paper_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_paper_id = validate_uuid(paper_id, "paper_id")
    try:
        paper = get_user_paper(current_user.id, valid_paper_id, client=client)
        citations = lookup_paper_citations(
            title=paper.get("title") or "",
            doi=paper.get("doi"),
        )
        return {
            "paper_id": valid_paper_id,
            **citations,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/{paper_id}", response_model=PaperResponse)
def retrieve_paper(
    paper_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_paper_id = validate_uuid(paper_id, "paper_id")
    try:
        paper = get_user_paper(current_user.id, valid_paper_id, client=client)
        return PaperResponse(
            message="Paper retrieved successfully.",
            paper=PaperRecord(**paper),
        )
    except Exception as error:
        raise handle_service_error(error) from None


@router.delete("/{paper_id}")
def delete_paper(
    paper_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_paper_id = validate_uuid(paper_id, "paper_id")
    try:
        result = delete_user_paper(current_user.id, valid_paper_id, client=client)
        return {
            "message": "Paper deleted successfully.",
            **result,
        }
    except Exception as error:
        raise handle_service_error(error) from None
