from typing import Any

from paper_manager import get_user_papers
from supabase_client import (
    DatabaseOperationError,
    create_supabase_client,
    extract_response_data,
)


def _aggregate_trends(papers: list[dict[str, Any]]) -> dict[str, Any]:
    year_counts: dict[int, int] = {}
    journal_counts: dict[str, int] = {}
    author_counts: dict[str, int] = {}

    for paper in papers:
        year = paper.get("publication_year")
        if isinstance(year, int):
            year_counts[year] = year_counts.get(year, 0) + 1

        journal = paper.get("journal")
        if isinstance(journal, str) and journal.strip():
            key = journal.strip()
            journal_counts[key] = journal_counts.get(key, 0) + 1

        authors = paper.get("authors")
        if isinstance(authors, list):
            for author in authors:
                if isinstance(author, str) and author.strip():
                    name = author.strip()
                    author_counts[name] = author_counts.get(name, 0) + 1
        elif isinstance(authors, str) and authors.strip():
            name = authors.strip()
            author_counts[name] = author_counts.get(name, 0) + 1

    publications_by_year = [
        {"year": year, "count": year_counts[year]}
        for year in sorted(year_counts)
    ]
    publications_by_journal = [
        {"journal": journal, "count": count}
        for journal, count in sorted(
            journal_counts.items(), key=lambda item: (-item[1], item[0])
        )
    ]
    top_authors = [
        {"author": author, "count": count}
        for author, count in sorted(
            author_counts.items(), key=lambda item: (-item[1], item[0])
        )
    ]

    return {
        "total_papers": len(papers),
        "publications_by_year": publications_by_year,
        "publications_by_journal": publications_by_journal,
        "top_authors": top_authors,
    }


def compute_research_trends(user_id: str, client: Any = None) -> dict[str, Any]:
    papers = get_user_papers(user_id, client=client)
    return _aggregate_trends(papers)


def get_research_trends(user_id: str | None = None, client: Any = None):
    if user_id is not None:
        return compute_research_trends(user_id, client=client)

    sb = client if client is not None else create_supabase_client()
    try:
        response = (
            sb.table("papers")
            .select("title, authors, publication_year, journal, abstract")
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to analyze research trends.") from error

    return _aggregate_trends(extract_response_data(response))
