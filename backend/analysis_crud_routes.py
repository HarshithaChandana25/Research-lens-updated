from typing import Any

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field

from analysis_manager import (
    create_analysis,
    delete_analysis,
    get_analysis,
    list_analyses,
    patch_analysis,
)
from supabase_client import (
    AuthenticatedUser,
    get_current_user,
    get_user_client,
    handle_service_error,
    validate_uuid,
)

router = APIRouter(prefix="/api/analyses", tags=["Analysis Persistence"])


class ChecklistItemModel(BaseModel):
    item: str
    status: str
    evidence: str | None = None
    page_number: int | None = None


class AnalysisCreateRequest(BaseModel):
    paper_id: str | None = None
    research_title: str = Field(default="Unable to Assess")
    authors: list[str] = Field(default_factory=list)
    abstract: str = Field(default="Unable to Assess")
    research_problem: str = Field(default="Unable to Assess")
    research_objectives: str = Field(default="Unable to Assess")
    methodology: str = Field(default="Unable to Assess")
    algorithms_models: str = Field(default="Unable to Assess")
    dataset: str = Field(default="Unable to Assess")
    experimental_setup: str = Field(default="Unable to Assess")
    evaluation_metrics: str = Field(default="Unable to Assess")
    results_findings: str = Field(default="Unable to Assess")
    limitations: str = Field(default="Unable to Assess")
    future_scope: str = Field(default="Unable to Assess")
    paper_summary: str = Field(default="Unable to Assess")
    reproducibility_checklist: list[ChecklistItemModel] = Field(default_factory=list)
    reporting_completeness: dict[str, Any] = Field(default_factory=dict)
    processing_coverage: dict[str, Any] = Field(default_factory=dict)


class AnalysisUpdateRequest(BaseModel):
    research_title: str | None = None
    authors: list[str] | None = None
    abstract: str | None = None
    research_problem: str | None = None
    research_objectives: str | None = None
    methodology: str | None = None
    algorithms_models: str | None = None
    dataset: str | None = None
    experimental_setup: str | None = None
    evaluation_metrics: str | None = None
    results_findings: str | None = None
    limitations: str | None = None
    future_scope: str | None = None
    paper_summary: str | None = None
    reproducibility_checklist: list[ChecklistItemModel] | None = None
    reporting_completeness: dict[str, Any] | None = None
    processing_coverage: dict[str, Any] | None = None


@router.post("/", status_code=status.HTTP_201_CREATED)
def save_analysis_record(
    payload: AnalysisCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    data = payload.model_dump()
    if data.get("paper_id") is not None:
        data["paper_id"] = validate_uuid(data["paper_id"], "paper_id")
    try:
        record = create_analysis(current_user.id, data, client=client)
        return {
            "message": "AI analysis saved successfully.",
            "analysis": record,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/")
def get_analysis_history(
    paper_id: str | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_paper_id = validate_uuid(paper_id, "paper_id") if paper_id is not None else None
    try:
        records = list_analyses(current_user.id, paper_id=valid_paper_id, client=client)
        return {
            "analyses": records,
            "total": len(records),
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/{analysis_id}")
def get_single_analysis(
    analysis_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_analysis_id = validate_uuid(analysis_id, "analysis_id")
    try:
        record = get_analysis(current_user.id, valid_analysis_id, client=client)
        return {
            "message": "AI analysis retrieved successfully.",
            "analysis": record,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.put("/{analysis_id}")
def update_analysis_record(
    analysis_id: str,
    payload: AnalysisUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_analysis_id = validate_uuid(analysis_id, "analysis_id")
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise handle_service_error(ValueError("No analysis fields provided to update."))
    try:
        record = patch_analysis(current_user.id, valid_analysis_id, updates, client=client)
        return {
            "message": "AI analysis updated successfully.",
            "analysis": record,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.delete("/{analysis_id}")
def remove_analysis_record(
    analysis_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_analysis_id = validate_uuid(analysis_id, "analysis_id")
    try:
        deleted = delete_analysis(current_user.id, valid_analysis_id, client=client)
        return {
            "message": "AI analysis deleted successfully.",
            "deleted": deleted,
        }
    except Exception as error:
        raise handle_service_error(error) from None
