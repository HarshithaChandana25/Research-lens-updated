import re
from typing import Any

from paper_manager import get_user_papers
from supabase_client import (
    DatabaseOperationError,
    create_supabase_client,
    extract_response_data,
)

_UNKNOWN_VALS = {"", "unable to assess", "not found", "n/a", "none", "unknown"}


def _split_terms(raw_value: Any) -> list[str]:
    if not isinstance(raw_value, str):
        return []
    cleaned = raw_value.strip()
    if cleaned.casefold() in _UNKNOWN_VALS:
        return []
    # Extract short named items if comma/semicolon separated, else keep concise snippet
    parts = [p.strip() for p in re.split(r"[,;\n]+", cleaned) if p.strip()]
    terms: list[str] = []
    for part in parts:
        if part.casefold() in _UNKNOWN_VALS:
            continue
        if len(part) <= 60:
            terms.append(part)
        if len(terms) >= 6:
            break
    if not terms and len(cleaned) <= 90:
        terms.append(cleaned)
    return terms


def _aggregate_trends(
    papers: list[dict[str, Any]],
    analyses: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    year_counts: dict[int, int] = {}
    journal_counts: dict[str, int] = {}
    author_counts: dict[str, int] = {}
    algorithm_counts: dict[str, int] = {}
    dataset_counts: dict[str, int] = {}
    methodologies: list[dict[str, Any]] = []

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

    for analysis in analyses or []:
        alg_raw = analysis.get("algorithms_models") or analysis.get("algorithms")
        for term in _split_terms(alg_raw):
            algorithm_counts[term] = algorithm_counts.get(term, 0) + 1

        ds_raw = analysis.get("dataset") or analysis.get("datasets")
        for term in _split_terms(ds_raw):
            dataset_counts[term] = dataset_counts.get(term, 0) + 1

        method_raw = analysis.get("methodology")
        if isinstance(method_raw, str) and method_raw.strip().casefold() not in _UNKNOWN_VALS:
            methodologies.append({
                "paper_id": analysis.get("paper_id"),
                "title": analysis.get("research_title") or "Analyzed Paper",
                "methodology": method_raw.strip()[:220],
            })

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
    top_algorithms = [
        {"name": name, "count": count}
        for name, count in sorted(
            algorithm_counts.items(), key=lambda item: (-item[1], item[0])
        )[:12]
    ]
    top_datasets = [
        {"name": name, "count": count}
        for name, count in sorted(
            dataset_counts.items(), key=lambda item: (-item[1], item[0])
        )[:12]
    ]

    return {
        "total_papers": len(papers),
        "total_analyses": len(analyses or []),
        "publications_by_year": publications_by_year,
        "publications_by_journal": publications_by_journal,
        "top_authors": top_authors,
        "top_algorithms": top_algorithms,
        "top_datasets": top_datasets,
        "methodologies": methodologies[:12],
    }


def compute_research_trends(user_id: str, client: Any = None) -> dict[str, Any]:
    sb = client if client is not None else create_supabase_client()
    papers = get_user_papers(user_id, client=sb)
    analyses: list[dict[str, Any]] = []
    try:
        resp = sb.table("analyses").select("*").eq("user_id", user_id).execute()
        analyses = extract_response_data(resp)
    except Exception:
        analyses = []
    return _aggregate_trends(papers, analyses)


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
