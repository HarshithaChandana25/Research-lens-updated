from typing import Any

from cache_utils import invalidate_user_workspace
from paper_manager import ensure_user_owns_paper, get_user_papers
from supabase_client import (
    DatabaseOperationError,
    ResourceNotFoundError,
    create_supabase_client,
    extract_response_data,
)


def _client(client: Any = None):
    return client if client is not None else create_supabase_client()


def add_relationship(
    source_paper_id: str,
    target_paper_id: str,
    relationship_type: str,
    description: str = "",
    *,
    user_id: str | None = None,
    client: Any = None,
) -> dict[str, Any]:
    if source_paper_id == target_paper_id:
        raise ValueError("A paper cannot have a relationship with itself.")

    sb = _client(client)
    if user_id is not None:
        ensure_user_owns_paper(user_id, source_paper_id, client=sb)
        ensure_user_owns_paper(user_id, target_paper_id, client=sb)

    data: dict[str, Any] = {
        "source_paper_id": source_paper_id,
        "target_paper_id": target_paper_id,
        "relationship_type": relationship_type.strip(),
        "description": description.strip(),
    }
    if user_id is not None:
        data["user_id"] = user_id

    try:
        response = sb.table("paper_relationships").insert(data).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to add paper relationship.") from error

    rows = extract_response_data(response)
    if not rows:
        raise DatabaseOperationError("Relationship insert did not return a record.")
    if user_id is not None:
        invalidate_user_workspace(user_id)
    return rows[0]


def view_relationships(
    *,
    user_id: str | None = None,
    user_paper_ids: set[str] | None = None,
    client: Any = None,
) -> list[dict[str, Any]]:
    sb = _client(client)
    try:
        response = (
            sb.table("paper_relationships")
            .select("*")
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to view paper relationships.") from error

    relationships = extract_response_data(response)
    if user_id is None and user_paper_ids is None:
        return relationships

    allowed_ids = (
        user_paper_ids
        if user_paper_ids is not None
        else {paper["id"] for paper in get_user_papers(user_id, client=sb)}
    )
    return [
        rel
        for rel in relationships
        if rel.get("source_paper_id") in allowed_ids
        and rel.get("target_paper_id") in allowed_ids
    ]


def delete_relationship(
    user_id: str,
    relationship_id: str,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    user_paper_ids = {paper["id"] for paper in get_user_papers(user_id, client=sb)}
    try:
        existing_resp = sb.table("paper_relationships").select("*").eq("id", relationship_id).execute()
        existing_rows = extract_response_data(existing_resp)
    except Exception as error:
        raise DatabaseOperationError("Unable to verify paper relationship.") from error

    if not existing_rows:
        raise ResourceNotFoundError(f"Relationship '{relationship_id}' was not found.")
    rel = existing_rows[0]
    if rel.get("user_id") != user_id and not (
        rel.get("source_paper_id") in user_paper_ids and rel.get("target_paper_id") in user_paper_ids
    ):
        raise ResourceNotFoundError(f"Relationship '{relationship_id}' was not found.")

    try:
        response = sb.table("paper_relationships").delete().eq("id", relationship_id).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to delete paper relationship.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Relationship '{relationship_id}' was not found.")
    invalidate_user_workspace(user_id)
    return rows[0]
