
from typing import Any

from supabase_client import (
    DatabaseOperationError,
    ResourceNotFoundError,
    create_supabase_client,
    extract_response_data,
)


def _client(client: Any = None):
    return client if client is not None else create_supabase_client()


def login_user(email: str, password: str):
    sb = create_supabase_client()
    response = sb.auth.sign_in_with_password({
        "email": email,
        "password": password,
    })
    return response.user


def ensure_user_owns_paper(user_id: str, paper_id: str, client: Any = None) -> dict[str, Any]:
    sb = _client(client)
    try:
        response = (
            sb.table("saved_papers")
            .select("paper_id, saved_at, papers(*)")
            .eq("user_id", user_id)
            .eq("paper_id", paper_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to verify paper ownership.") from error

    rows = extract_response_data(response)
    if not rows or not rows[0].get("papers"):
        raise ResourceNotFoundError(f"Paper '{paper_id}' was not found for this user.")
    return rows[0]


def create_and_save_paper(
    user_id: str,
    *,
    title: str,
    abstract: str | None = None,
    authors: list[str] | None = None,
    doi: str | None = None,
    publication_year: int | None = None,
    journal: str | None = None,
    paper_url: str | None = None,
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    paper_payload: dict[str, Any] = {
        "title": title.strip(),
        "abstract": abstract.strip() if isinstance(abstract, str) and abstract.strip() else None,
        "authors": authors or [],
        "doi": doi.strip() if isinstance(doi, str) and doi.strip() else None,
        "publication_year": publication_year,
        "journal": journal.strip() if isinstance(journal, str) and journal.strip() else None,
        "paper_url": paper_url.strip() if isinstance(paper_url, str) and paper_url.strip() else None,
    }
    try:
        paper_resp = sb.table("papers").insert(paper_payload).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to create paper record.") from error

    created_rows = extract_response_data(paper_resp)
    if not created_rows:
        raise DatabaseOperationError("Paper insert did not return a created record.")
    paper = created_rows[0]

    try:
        saved_resp = (
            sb.table("saved_papers")
            .insert({"user_id": user_id, "paper_id": paper["id"]})
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Paper was created but could not be linked to the user.") from error

    saved_rows = extract_response_data(saved_resp)
    saved_at = saved_rows[0].get("saved_at") if saved_rows else None
    return {**paper, "saved_at": saved_at}


def get_user_papers(user_id: str, client: Any = None) -> list[dict[str, Any]]:
    sb = _client(client)
    try:
        response = (
            sb.table("saved_papers")
            .select("paper_id, saved_at, papers(*)")
            .eq("user_id", user_id)
            .order("saved_at", desc=True)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to retrieve user papers.") from error

    rows = extract_response_data(response)
    papers = []
    for row in rows:
        paper = row.get("papers")
        if isinstance(paper, dict):
            papers.append({**paper, "saved_at": row.get("saved_at")})
    return papers


def get_user_paper(user_id: str, paper_id: str, client: Any = None) -> dict[str, Any]:
    row = ensure_user_owns_paper(user_id, paper_id, client=client)
    return {**row["papers"], "saved_at": row.get("saved_at")}


def delete_user_paper(user_id: str, paper_id: str, client: Any = None) -> dict[str, Any]:
    sb = _client(client)
    ensure_user_owns_paper(user_id, paper_id, client=client)

    try:
        sb.table("saved_papers").delete().eq("user_id", user_id).eq("paper_id", paper_id).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to remove paper from user library.") from error

    deleted_paper_record = False
    try:
        remaining = (
            sb.table("saved_papers")
            .select("paper_id")
            .eq("paper_id", paper_id)
            .limit(1)
            .execute()
        )
        if not extract_response_data(remaining):
            sb.table("papers").delete().eq("id", paper_id).execute()
            deleted_paper_record = True
    except Exception:
        deleted_paper_record = False

    return {"paper_id": paper_id, "deleted_paper_record": deleted_paper_record}


def save_paper(user_id: str, paper_id: str, client: Any = None) -> list[dict[str, Any]]:
    sb = _client(client)
    try:
        paper_check = sb.table("papers").select("id").eq("id", paper_id).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to verify target paper.") from error

    if not extract_response_data(paper_check):
        raise ResourceNotFoundError(f"Paper '{paper_id}' was not found.")

    try:
        existing = (
            sb.table("saved_papers")
            .select("*")
            .eq("user_id", user_id)
            .eq("paper_id", paper_id)
            .execute()
        )
        existing_rows = extract_response_data(existing)
        if existing_rows:
            return existing_rows

        response = sb.table("saved_papers").insert({
            "user_id": user_id,
            "paper_id": paper_id,
        }).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to save paper.") from error

    return extract_response_data(response)


def view_saved_papers(user_id: str, client: Any = None) -> list[dict[str, Any]]:
    sb = _client(client)
    try:
        response = (
            sb.table("saved_papers")
            .select("paper_id, saved_at, papers(*)")
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to retrieve saved papers.") from error

    return extract_response_data(response)


def delete_saved_paper(user_id: str, paper_id: str, client: Any = None) -> bool:
    sb = _client(client)
    try:
        response = (
            sb.table("saved_papers")
            .delete()
            .eq("user_id", user_id)
            .eq("paper_id", paper_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Error deleting saved paper.") from error

    if not extract_response_data(response):
        raise ResourceNotFoundError("Paper was not found in your saved list.")
    return True
