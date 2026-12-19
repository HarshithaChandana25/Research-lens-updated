from typing import Any

from paper_manager import ensure_user_owns_paper
from supabase_client import (
    DatabaseOperationError,
    ResourceNotFoundError,
    create_supabase_client,
    extract_response_data,
)


def _client(client: Any = None):
    return client if client is not None else create_supabase_client()


def save_comparison(
    user_id: str,
    paper1_id: str,
    paper2_id: str,
    comparison_result: dict[str, Any] | str,
    similarities: str,
    differences: str,
    missing_information: str,
    client: Any = None,
) -> dict[str, Any]:
    if paper1_id == paper2_id:
        raise ValueError("Cannot compare a paper with itself.")

    sb = _client(client)
    ensure_user_owns_paper(user_id, paper1_id, client=sb)
    ensure_user_owns_paper(user_id, paper2_id, client=sb)

    data = {
        "user_id": user_id,
        "paper1_id": paper1_id,
        "paper2_id": paper2_id,
        "comparison_result": comparison_result,
        "similarities": similarities,
        "differences": differences,
        "missing_information": missing_information,
    }
    try:
        response = sb.table("comparisons").insert(data).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to save paper comparison.") from error

    rows = extract_response_data(response)
    if not rows:
        raise DatabaseOperationError("Comparison insert did not return a record.")
    return rows[0]


def view_comparisons(user_id: str, client: Any = None) -> list[dict[str, Any]]:
    sb = _client(client)
    try:
        response = (
            sb.table("comparisons")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to view comparisons.") from error

    return extract_response_data(response)


def delete_comparison(
    user_id: str,
    comparison_id: str,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    try:
        response = (
            sb.table("comparisons")
            .delete()
            .eq("user_id", user_id)
            .eq("id", comparison_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to delete comparison.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Comparison '{comparison_id}' was not found.")
    return rows[0]
