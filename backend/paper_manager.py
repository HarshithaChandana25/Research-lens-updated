
import logging
from typing import Any

from cache_utils import invalidate_user_workspace, workspace_cache
from supabase_client import (
    DatabaseOperationError,
    ResourceNotFoundError,
    create_supabase_client,
    extract_response_data,
)


logger = logging.getLogger(__name__)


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
    normalized_title = title.strip()
    normalized_doi = doi.strip() if isinstance(doi, str) and doi.strip() else None

    # Duplicate prevention within user's library (by DOI or exact case-insensitive title)
    try:
        existing_saved = (
            sb.table("saved_papers")
            .select("paper_id, saved_at, papers(*)")
            .eq("user_id", user_id)
            .execute()
        )
        for row in extract_response_data(existing_saved):
            existing_paper = row.get("papers")
            if not isinstance(existing_paper, dict):
                continue
            existing_title = (existing_paper.get("title") or "").strip()
            existing_doi = (existing_paper.get("doi") or "").strip()
            if (normalized_doi and existing_doi and existing_doi.casefold() == normalized_doi.casefold()) or (
                existing_title and existing_title.casefold() == normalized_title.casefold()
            ):
                return {**existing_paper, "saved_at": row.get("saved_at")}
    except Exception as error:
        logger.warning(
            "Duplicate pre-check on saved_papers failed",
            extra={"event": "duplicate_precheck_failed", "error_type": type(error).__name__},
        )

    # Reuse existing shared catalogue paper if DOI matches
    reused_paper: dict[str, Any] | None = None
    if normalized_doi:
        try:
            doi_resp = sb.table("papers").select("*").ilike("doi", normalized_doi).limit(1).execute()
            doi_rows = extract_response_data(doi_resp)
            if doi_rows:
                reused_paper = doi_rows[0]
        except Exception:
            reused_paper = None

    if reused_paper is not None:
        paper = reused_paper
        created_new_paper = False
    else:
        paper_payload: dict[str, Any] = {
            "title": normalized_title,
            "abstract": abstract.strip() if isinstance(abstract, str) and abstract.strip() else None,
            "authors": authors or [],
            "doi": normalized_doi,
            "publication_year": publication_year,
            "journal": journal.strip() if isinstance(journal, str) and journal.strip() else None,
            "paper_url": paper_url.strip() if isinstance(paper_url, str) and paper_url.strip() else None,
        }
        try:
            # The papers table is a shared catalogue; ownership is recorded separately
            # in saved_papers. The authenticated user's JWT is supplied by get_user_client.
            paper_resp = sb.table("papers").insert(paper_payload).execute()
        except Exception as error:
            # Keep the API response safe, but retain the actual PostgREST diagnostic in
            # the backend log so schema/RLS failures can be identified without guessing.
            logger.exception(
                "Supabase paper insert failed",
                extra={"event": "paper_insert_failed", "error_type": type(error).__name__},
            )
            raise DatabaseOperationError(
                "Unable to create paper record. Check the Supabase papers table schema "
                "and authenticated INSERT policy; see the backend log for the database diagnostic."
            ) from error

        created_rows = extract_response_data(paper_resp)
        if not created_rows:
            raise DatabaseOperationError("Paper insert did not return a created record.")
        paper = created_rows[0]
        created_new_paper = True

    try:
        saved_resp = (
            sb.table("saved_papers")
            .insert({"user_id": user_id, "paper_id": paper["id"]})
            .execute()
        )
    except Exception as error:
        logger.exception(
            "Supabase saved_papers insert failed",
            extra={"event": "saved_paper_link_failed", "error_type": type(error).__name__},
        )
        # Best-effort cleanup prevents an unlinked catalogue record when the second
        # insert is rejected. This record was created by this request only.
        if created_new_paper:
            try:
                sb.table("papers").delete().eq("id", paper["id"]).execute()
            except Exception:
                logger.warning(
                    "Could not clean up paper after saved_papers insert failed",
                    extra={"event": "orphan_paper_cleanup_failed"},
                )
        raise DatabaseOperationError(
            "Paper was created but could not be linked to your library. Check the "
            "saved_papers INSERT policy for the authenticated user; see backend log."
        ) from error

    invalidate_user_workspace(user_id)
    saved_rows = extract_response_data(saved_resp)
    saved_at = saved_rows[0].get("saved_at") if saved_rows else None
    return {**paper, "saved_at": saved_at}


def get_user_papers(user_id: str, client: Any = None) -> list[dict[str, Any]]:
    cache_key = f"user:{user_id}:papers"
    if client is None:
        cached = workspace_cache.get(cache_key)
        if cached is not None:
            return cached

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
    if client is None:
        workspace_cache.set(cache_key, papers)
    return papers


def get_user_paper(user_id: str, paper_id: str, client: Any = None) -> dict[str, Any]:
    row = ensure_user_owns_paper(user_id, paper_id, client=client)
    return {**row["papers"], "saved_at": row.get("saved_at")}


def delete_user_paper(user_id: str, paper_id: str, client: Any = None) -> dict[str, Any]:
    """Remove a paper from the user's saved_papers library without deleting the shared catalogue paper."""
    sb = _client(client)
    ensure_user_owns_paper(user_id, paper_id, client=client)

    try:
        sb.table("saved_papers").delete().eq("user_id", user_id).eq("paper_id", paper_id).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to remove paper from user library.") from error

    invalidate_user_workspace(user_id)
    return {"paper_id": paper_id, "deleted_paper_record": False}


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

    invalidate_user_workspace(user_id)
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
    invalidate_user_workspace(user_id)
    return True
