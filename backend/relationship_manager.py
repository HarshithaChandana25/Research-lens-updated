from typing import Any

from paper_manager import ensure_user_owns_paper, get_user_papers
from supabase_client import (
    DatabaseOperationError,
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

    data = {
        "source_paper_id": source_paper_id,
        "target_paper_id": target_paper_id,
        "relationship_type": relationship_type.strip(),
        "description": description.strip(),
    }
    try:
        response = sb.table("paper_relationships").insert(data).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to add paper relationship.") from error

    rows = extract_response_data(response)
    if not rows:
        raise DatabaseOperationError("Relationship insert did not return a record.")
    return rows[0]


def view_relationships(
    *,
    user_id: str | None = None,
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
    if user_id is None:
        return relationships

    user_paper_ids = {paper["id"] for paper in get_user_papers(user_id, client=sb)}
    return [
        rel
        for rel in relationships
        if rel.get("source_paper_id") in user_paper_ids
        and rel.get("target_paper_id") in user_paper_ids
    ]
