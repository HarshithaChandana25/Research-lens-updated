from typing import Any

from cache_utils import invalidate_user_workspace
from paper_manager import ensure_user_owns_paper
from supabase_client import (
    DatabaseOperationError,
    ResourceNotFoundError,
    create_supabase_client,
    extract_response_data,
)


def _client(client: Any = None):
    return client if client is not None else create_supabase_client()


def ensure_user_owns_collection(
    user_id: str,
    collection_id: str,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    try:
        response = (
            sb.table("collections")
            .select("*")
            .eq("id", collection_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to verify collection ownership.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Collection '{collection_id}' was not found.")
    return rows[0]


def create_collection(
    user_id: str,
    collection_name: str,
    description: str = "",
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    data = {
        "user_id": user_id,
        "collection_name": collection_name.strip(),
        "description": description.strip(),
    }
    try:
        response = sb.table("collections").insert(data).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to create collection.") from error

    rows = extract_response_data(response)
    if not rows:
        raise DatabaseOperationError("Collection insert did not return a record.")
    return rows[0]


def view_collections(user_id: str, client: Any = None) -> list[dict[str, Any]]:
    sb = _client(client)
    try:
        response = (
            sb.table("collections")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to retrieve collections.") from error

    return extract_response_data(response)


def add_paper_to_collection(
    collection_id: str,
    paper_id: str,
    *,
    user_id: str | None = None,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    if user_id is not None:
        ensure_user_owns_collection(user_id, collection_id, client=sb)
        ensure_user_owns_paper(user_id, paper_id, client=sb)

    try:
        existing = (
            sb.table("collection_papers")
            .select("*")
            .eq("collection_id", collection_id)
            .eq("paper_id", paper_id)
            .execute()
        )
        existing_rows = extract_response_data(existing)
        if existing_rows:
            return existing_rows[0]

        response = sb.table("collection_papers").insert({
            "collection_id": collection_id,
            "paper_id": paper_id,
        }).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to add paper to collection.") from error

    rows = extract_response_data(response)
    if not rows:
        raise DatabaseOperationError("Adding paper to collection did not return a record.")
    return rows[0]


def view_papers_in_collection(
    collection_id: str,
    *,
    user_id: str | None = None,
    client: Any = None,
) -> list[dict[str, Any]]:
    sb = _client(client)
    if user_id is not None:
        ensure_user_owns_collection(user_id, collection_id, client=sb)

    try:
        response = (
            sb.table("collection_papers")
            .select("paper_id, added_at, papers(*)")
            .eq("collection_id", collection_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to view papers in collection.") from error

    return extract_response_data(response)


def remove_paper_from_collection(
    collection_id: str,
    paper_id: str,
    *,
    user_id: str | None = None,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    if user_id is not None:
        ensure_user_owns_collection(user_id, collection_id, client=sb)

    try:
        response = (
            sb.table("collection_papers")
            .delete()
            .eq("collection_id", collection_id)
            .eq("paper_id", paper_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to remove paper from collection.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(
            f"Paper '{paper_id}' was not found in collection '{collection_id}'."
        )
    return rows[0]


def update_collection(
    user_id: str,
    collection_id: str,
    *,
    collection_name: str | None = None,
    description: str | None = None,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    ensure_user_owns_collection(user_id, collection_id, client=sb)
    updates: dict[str, Any] = {}
    if collection_name is not None:
        stripped = collection_name.strip()
        if not stripped:
            raise ValueError("Collection name cannot be blank.")
        updates["collection_name"] = stripped
    if description is not None:
        updates["description"] = description.strip()
    if not updates:
        raise ValueError("No collection fields provided to update.")

    try:
        response = (
            sb.table("collections")
            .update(updates)
            .eq("id", collection_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to update collection.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Collection '{collection_id}' was not found.")
    invalidate_user_workspace(user_id)
    return rows[0]


def delete_collection(
    user_id: str,
    collection_id: str,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    ensure_user_owns_collection(user_id, collection_id, client=sb)
    try:
        sb.table("collection_papers").delete().eq("collection_id", collection_id).execute()
    except Exception:
        pass
    try:
        response = (
            sb.table("collections")
            .delete()
            .eq("id", collection_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to delete collection.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Collection '{collection_id}' was not found.")
    invalidate_user_workspace(user_id)
    return rows[0]
