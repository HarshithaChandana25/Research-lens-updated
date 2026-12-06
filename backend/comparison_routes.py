from typing import Any

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field

from comparison_manager import delete_comparison, save_comparison, view_comparisons
from supabase_client import (
    AuthenticatedUser,
    get_current_user,
    get_user_client,
    handle_service_error,
    validate_uuid,
)

router = APIRouter(prefix="/api/comparisons", tags=["Paper Comparisons"])


class ComparisonCreateRequest(BaseModel):
    paper1_id: str
    paper2_id: str
    comparison_result: dict[str, Any] | str
    similarities: str = Field(default="", max_length=20_000)
    differences: str = Field(default="", max_length=20_000)
    missing_information: str = Field(default="", max_length=20_000)


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_comparison(
    payload: ComparisonCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_p1 = validate_uuid(payload.paper1_id, "paper1_id")
    valid_p2 = validate_uuid(payload.paper2_id, "paper2_id")
    try:
        comparison = save_comparison(
            current_user.id,
            valid_p1,
            valid_p2,
            payload.comparison_result,
            payload.similarities,
            payload.differences,
            payload.missing_information,
            client=client,
        )
        return {
            "message": "Paper comparison saved successfully.",
            "comparison": comparison,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/")
def list_comparisons(
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        comparisons = view_comparisons(current_user.id, client=client)
        return {
            "comparisons": comparisons,
            "total": len(comparisons),
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.delete("/{comparison_id}")
def remove_comparison(
    comparison_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_comparison_id = validate_uuid(comparison_id, "comparison_id")
    try:
        deleted = delete_comparison(current_user.id, valid_comparison_id, client=client)
        return {
            "message": "Paper comparison deleted successfully.",
            "deleted": deleted,
        }
    except Exception as error:
        raise handle_service_error(error) from None
