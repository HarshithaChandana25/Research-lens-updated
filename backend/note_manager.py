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


def add_note(
    user_id: str,
    paper_id: str,
    note_title: str,
    note_content: str,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    ensure_user_owns_paper(user_id, paper_id, client=sb)

    data = {
        "user_id": user_id,
        "paper_id": paper_id,
        "note_title": note_title.strip(),
        "note_content": note_content.strip(),
    }
    try:
        response = sb.table("notes").insert(data).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to add note.") from error

    rows = extract_response_data(response)
    if not rows:
        raise DatabaseOperationError("Note insert did not return a record.")
    return rows[0]


def view_notes(
    user_id: str,
    paper_id: str | None = None,
    client: Any = None,
) -> list[dict[str, Any]]:
    sb = _client(client)
    try:
        query = sb.table("notes").select("*").eq("user_id", user_id)
        if paper_id is not None:
            query = query.eq("paper_id", paper_id)
        response = query.order("created_at", desc=True).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to view notes.") from error

    return extract_response_data(response)


def delete_note(
    user_id: str,
    note_id: str,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    try:
        response = (
            sb.table("notes")
            .delete()
            .eq("user_id", user_id)
            .eq("id", note_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to delete note.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Note '{note_id}' was not found.")
    return rows[0]


def update_note(
    user_id: str,
    note_id: str,
    *,
    note_title: str | None = None,
    note_content: str | None = None,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    updates: dict[str, Any] = {}
    if note_title is not None:
        stripped = note_title.strip()
        if not stripped:
            raise ValueError("Note title cannot be blank.")
        updates["note_title"] = stripped
    if note_content is not None:
        stripped = note_content.strip()
        if not stripped:
            raise ValueError("Note content cannot be blank.")
        updates["note_content"] = stripped
    if not updates:
        raise ValueError("No note fields provided to update.")

    try:
        response = (
            sb.table("notes")
            .update(updates)
            .eq("user_id", user_id)
            .eq("id", note_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to update note.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Note '{note_id}' was not found.")
    return rows[0]
