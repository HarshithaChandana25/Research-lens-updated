from typing import Any

from paper_manager import get_user_papers
from supabase_client import (
    DatabaseOperationError,
    create_supabase_client,
    extract_response_data,
)


def check_duplicate_paper(
    title: str,
    doi: str | None = None,
    *,
    user_id: str | None = None,
    client: Any = None,
) -> list[dict[str, Any]]:
    normalized_title = (title or "").strip()
    normalized_doi = doi.strip() if isinstance(doi, str) and doi.strip() else None

    if not normalized_title and not normalized_doi:
        raise ValueError("Paper title or DOI must be provided.")

    if user_id is not None:
        papers = get_user_papers(user_id, client=client)
        duplicates: dict[str, dict[str, Any]] = {}
        for paper in papers:
            paper_title = (paper.get("title") or "").strip()
            paper_doi = (paper.get("doi") or "").strip()
            title_match = bool(normalized_title) and paper_title.casefold() == normalized_title.casefold()
            doi_match = bool(normalized_doi) and bool(paper_doi) and paper_doi.casefold() == normalized_doi.casefold()
            if title_match or doi_match:
                duplicates[paper["id"]] = paper
        return list(duplicates.values())

    sb = client if client is not None else create_supabase_client()
    duplicates = {}
    try:
        if normalized_title:
            title_response = (
                sb.table("papers")
                .select("*")
                .ilike("title", normalized_title)
                .execute()
            )
            for paper in extract_response_data(title_response):
                duplicates[paper["id"]] = paper

        if normalized_doi:
            doi_response = (
                sb.table("papers")
                .select("*")
                .ilike("doi", normalized_doi)
                .execute()
            )
            for paper in extract_response_data(doi_response):
                duplicates[paper["id"]] = paper
    except Exception as error:
        raise DatabaseOperationError("Unable to check duplicate papers.") from error

    return list(duplicates.values())
