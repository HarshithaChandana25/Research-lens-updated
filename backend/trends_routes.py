from typing import Any

from fastapi import APIRouter, Depends

from research_trends import compute_research_trends
from supabase_client import (
    AuthenticatedUser,
    get_current_user,
    get_user_client,
    handle_service_error,
)

router = APIRouter(prefix="/api/trends", tags=["Research Trends"])


@router.get("/")
def get_trends(
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        return compute_research_trends(current_user.id, client=client)
    except Exception as error:
        raise handle_service_error(error) from None
