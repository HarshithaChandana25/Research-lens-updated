import logging
import re
from typing import Any

import httpx

from cache_utils import discovery_cache

logger = logging.getLogger(__name__)

OPENALEX_BASE_URL = "https://api.openalex.org"
SEMANTIC_SCHOLAR_BASE_URL = "https://api.semanticscholar.org/graph/v1"
_REQUEST_TIMEOUT = 10.0
_HEADERS = {
    "User-Agent": "ResearchLens/2.1 (academic-research-platform; mailto:researchlens@example.org)"
}


def _normalize_doi(raw_doi: str | None) -> str | None:
    if not isinstance(raw_doi, str) or not raw_doi.strip():
        return None
    cleaned = raw_doi.strip()
    cleaned = re.sub(r"^https?://(dx\.)?doi\.org/", "", cleaned, flags=re.IGNORECASE)
    return cleaned.strip() or None


def _reconstruct_openalex_abstract(inverted_index: dict[str, list[int]] | None) -> str | None:
    if not isinstance(inverted_index, dict) or not inverted_index:
        return None
    positions: list[tuple[int, str]] = []
    for word, idxs in inverted_index.items():
        if not isinstance(word, str) or not isinstance(idxs, list):
            continue
        for pos in idxs:
            if isinstance(pos, int):
                positions.append((pos, word))
    if not positions:
        return None
    positions.sort(key=lambda item: item[0])
    return " ".join(word for _, word in positions)


def _normalize_openalex_work(work: dict[str, Any]) -> dict[str, Any] | None:
    title = (work.get("display_name") or work.get("title") or "").strip()
    if not title:
        return None

    authors = []
    for authorship in work.get("authorships") or []:
        author_obj = authorship.get("author") if isinstance(authorship, dict) else None
        name = author_obj.get("display_name") if isinstance(author_obj, dict) else None
        if isinstance(name, str) and name.strip():
            authors.append(name.strip())

    primary_location = work.get("primary_location") or {}
    source_obj = primary_location.get("source") if isinstance(primary_location, dict) else {}
    venue = source_obj.get("display_name") if isinstance(source_obj, dict) else None

    oa = work.get("open_access") or {}
    paper_url = oa.get("oa_url") or primary_location.get("landing_page_url") or work.get("id")

    topics = []
    primary_topic = work.get("primary_topic")
    if isinstance(primary_topic, dict) and primary_topic.get("display_name"):
        topics.append(primary_topic["display_name"])
    for topic in work.get("topics") or []:
        if isinstance(topic, dict) and topic.get("display_name") and topic["display_name"] not in topics:
            topics.append(topic["display_name"])
        if len(topics) >= 4:
            break

    abstract = _reconstruct_openalex_abstract(work.get("abstract_inverted_index"))
    doi = _normalize_doi(work.get("doi"))

    return {
        "id": work.get("id") or f"oa-{doi or title[:32]}",
        "source": "OpenAlex",
        "title": title,
        "authors": authors,
        "publication_year": work.get("publication_year"),
        "journal": venue or "Academic Publication",
        "abstract": abstract,
        "doi": doi,
        "citations": work.get("cited_by_count") or 0,
        "reference_count": len(work.get("referenced_works") or []),
        "paper_url": paper_url,
        "topic": topics[0] if topics else "Research",
        "tags": topics,
        "referenced_work_ids": (work.get("referenced_works") or [])[:15],
        "openalex_id": work.get("id"),
        "isLiveApiResult": True,
    }


def _normalize_s2_paper(paper: dict[str, Any]) -> dict[str, Any] | None:
    title = (paper.get("title") or "").strip()
    if not title:
        return None

    authors = [
        a.get("name").strip()
        for a in (paper.get("authors") or [])
        if isinstance(a, dict) and isinstance(a.get("name"), str) and a.get("name").strip()
    ]
    external_ids = paper.get("externalIds") or {}
    doi = _normalize_doi(external_ids.get("DOI") if isinstance(external_ids, dict) else None)
    oa_pdf = paper.get("openAccessPdf") or {}
    paper_url = (oa_pdf.get("url") if isinstance(oa_pdf, dict) else None) or paper.get("url")
    fields = [f for f in (paper.get("fieldsOfStudy") or []) if isinstance(f, str) and f.strip()]

    return {
        "id": paper.get("paperId") or f"s2-{doi or title[:32]}",
        "source": "Semantic Scholar",
        "title": title,
        "authors": authors,
        "publication_year": paper.get("year"),
        "journal": paper.get("venue") or "Academic Publication",
        "abstract": paper.get("abstract") or None,
        "doi": doi,
        "citations": paper.get("citationCount") or 0,
        "reference_count": paper.get("referenceCount") or 0,
        "paper_url": paper_url,
        "topic": fields[0] if fields else "Research",
        "tags": fields[:4],
        "semantic_scholar_id": paper.get("paperId"),
        "isLiveApiResult": True,
    }


def search_academic_papers(
    query: str,
    *,
    limit: int = 12,
    source: str = "all",
    year_from: int | None = None,
    year_to: int | None = None,
    author: str | None = None,
) -> dict[str, Any]:
    cleaned_query = (query or "").strip()
    if not cleaned_query:
        raise ValueError("Search query cannot be empty.")

    bounded_limit = max(1, min(int(limit), 25))
    normalized_source = (source or "all").strip().lower()
    author_filter = (author or "").strip()
    effective_query = f"{cleaned_query} {author_filter}".strip() if author_filter else cleaned_query

    cache_key = (
        f"search:{normalized_source}:{bounded_limit}:{year_from}:{year_to}:{effective_query.casefold()}"
    )
    cached = discovery_cache.get(cache_key)
    if cached is not None:
        return {**cached, "cached": True}

    results: list[dict[str, Any]] = []
    warnings: list[str] = []
    sources_used: list[str] = []

    with httpx.Client(timeout=_REQUEST_TIMEOUT, headers=_HEADERS, follow_redirects=True) as client:
        if normalized_source in {"all", "openalex"}:
            try:
                oa_params: dict[str, Any] = {
                    "search": effective_query,
                    "per-page": bounded_limit,
                    "sort": "relevance_score:desc",
                }
                filters = []
                if year_from is not None and year_to is not None:
                    filters.append(f"publication_year:{year_from}-{year_to}")
                elif year_from is not None:
                    filters.append(f"from_publication_date:{year_from}-01-01")
                elif year_to is not None:
                    filters.append(f"to_publication_date:{year_to}-12-31")
                if filters:
                    oa_params["filter"] = ",".join(filters)

                resp = client.get(f"{OPENALEX_BASE_URL}/works", params=oa_params)
                if resp.status_code == 200:
                    payload = resp.json()
                    for work in payload.get("results") or []:
                        norm = _normalize_openalex_work(work)
                        if norm:
                            results.append(norm)
                    sources_used.append("OpenAlex")
                else:
                    warnings.append(f"OpenAlex returned HTTP {resp.status_code}.")
            except Exception as error:
                logger.warning("OpenAlex search failed: %s", type(error).__name__)
                warnings.append("OpenAlex API is temporarily unreachable.")

        if normalized_source in {"all", "semantic_scholar"}:
            try:
                s2_fields = (
                    "paperId,title,abstract,authors,year,venue,"
                    "citationCount,referenceCount,openAccessPdf,fieldsOfStudy,externalIds,url"
                )
                s2_params: dict[str, Any] = {
                    "query": effective_query,
                    "limit": bounded_limit,
                    "fields": s2_fields,
                }
                if year_from is not None or year_to is not None:
                    start_y = year_from or 1900
                    end_y = year_to or 2100
                    s2_params["year"] = f"{start_y}-{end_y}"

                resp = client.get(f"{SEMANTIC_SCHOLAR_BASE_URL}/paper/search", params=s2_params)
                if resp.status_code == 200:
                    payload = resp.json()
                    for item in payload.get("data") or []:
                        norm = _normalize_s2_paper(item)
                        if norm:
                            results.append(norm)
                    sources_used.append("Semantic Scholar")
                elif resp.status_code == 429:
                    warnings.append("Semantic Scholar rate limit reached; showing OpenAlex results where available.")
                else:
                    warnings.append(f"Semantic Scholar returned HTTP {resp.status_code}.")
            except Exception as error:
                logger.warning("Semantic Scholar search failed: %s", type(error).__name__)
                warnings.append("Semantic Scholar API is temporarily unreachable.")

    # Deduplicate by normalized DOI or normalized title
    deduped: list[dict[str, Any]] = []
    seen_dois: set[str] = set()
    seen_titles: set[str] = set()
    for paper in results:
        doi_key = (paper.get("doi") or "").casefold()
        title_key = re.sub(r"\s+", " ", (paper.get("title") or "").strip()).casefold()
        if doi_key and doi_key in seen_dois:
            continue
        if title_key and title_key in seen_titles:
            continue
        if author_filter:
            authors_joined = " ".join(paper.get("authors") or []).casefold()
            if author_filter.casefold() not in authors_joined and author_filter.casefold() not in title_key:
                continue
        if doi_key:
            seen_dois.add(doi_key)
        if title_key:
            seen_titles.add(title_key)
        deduped.append(paper)

    response_payload = {
        "query": cleaned_query,
        "papers": deduped[:bounded_limit],
        "total": min(len(deduped), bounded_limit),
        "sources_used": sources_used,
        "warnings": warnings,
        "cached": False,
    }
    if sources_used:
        discovery_cache.set(cache_key, response_payload)
    return response_payload


def _compact_citation_node(work: dict[str, Any]) -> dict[str, Any] | None:
    norm = _normalize_openalex_work(work)
    if not norm:
        return None
    return {
        "id": norm["id"],
        "title": norm["title"],
        "authors": norm["authors"],
        "year": norm["publication_year"],
        "venue": norm["journal"],
        "citations": norm["citations"],
        "doi": norm["doi"],
        "paper_url": norm["paper_url"],
    }


def lookup_paper_citations(title: str = "", doi: str | None = None) -> dict[str, Any]:
    cleaned_doi = _normalize_doi(doi)
    cleaned_title = (title or "").strip()
    if not cleaned_doi and not cleaned_title:
        raise ValueError("A paper title or DOI is required to look up citations.")

    cache_key = f"citations:{cleaned_doi or ''}:{cleaned_title.casefold()}"
    cached = discovery_cache.get(cache_key)
    if cached is not None:
        return {**cached, "cached": True}

    warnings: list[str] = []
    root_work: dict[str, Any] | None = None
    incoming: list[dict[str, Any]] = []
    outgoing: list[dict[str, Any]] = []
    source_used: str | None = None

    with httpx.Client(timeout=_REQUEST_TIMEOUT, headers=_HEADERS, follow_redirects=True) as client:
        # 1. Resolve paper on OpenAlex
        try:
            if cleaned_doi:
                resp = client.get(f"{OPENALEX_BASE_URL}/works/https://doi.org/{cleaned_doi}")
                if resp.status_code == 200:
                    root_work = resp.json()
            if root_work is None and cleaned_title:
                resp = client.get(
                    f"{OPENALEX_BASE_URL}/works",
                    params={"search": cleaned_title, "per-page": 3},
                )
                if resp.status_code == 200:
                    candidates = resp.json().get("results") or []
                    for cand in candidates:
                        cand_title = (cand.get("display_name") or cand.get("title") or "").strip()
                        if cand_title.casefold() == cleaned_title.casefold():
                            root_work = cand
                            break
                    if root_work is None and candidates:
                        # Only accept close match if significant word overlap exists
                        target_words = set(re.findall(r"\w+", cleaned_title.casefold()))
                        cand_title = (candidates[0].get("display_name") or "").casefold()
                        cand_words = set(re.findall(r"\w+", cand_title))
                        if target_words and len(target_words & cand_words) / len(target_words) >= 0.65:
                            root_work = candidates[0]

            if root_work and root_work.get("id"):
                source_used = "OpenAlex"
                oa_short_id = str(root_work["id"]).rstrip("/").split("/")[-1]
                # Incoming citations (works that cite this paper)
                citing_resp = client.get(
                    f"{OPENALEX_BASE_URL}/works",
                    params={
                        "filter": f"cites:{oa_short_id}",
                        "sort": "cited_by_count:desc",
                        "per-page": 12,
                    },
                )
                if citing_resp.status_code == 200:
                    for item in citing_resp.json().get("results") or []:
                        node = _compact_citation_node(item)
                        if node:
                            incoming.append(node)

                # Outgoing references (works cited by this paper)
                ref_ids = [
                    str(r).rstrip("/").split("/")[-1]
                    for r in (root_work.get("referenced_works") or [])[:12]
                    if r
                ]
                if ref_ids:
                    ref_resp = client.get(
                        f"{OPENALEX_BASE_URL}/works",
                        params={
                            "filter": f"openalex:{'|'.join(ref_ids)}",
                            "per-page": len(ref_ids),
                        },
                    )
                    if ref_resp.status_code == 200:
                        for item in ref_resp.json().get("results") or []:
                            node = _compact_citation_node(item)
                            if node:
                                outgoing.append(node)
        except Exception as error:
            logger.warning("OpenAlex citation lookup failed: %s", type(error).__name__)
            warnings.append("OpenAlex citation lookup is temporarily unavailable.")

        # 2. Fallback to Semantic Scholar if OpenAlex did not find the work
        if root_work is None:
            try:
                lookup_id = f"DOI:{cleaned_doi}" if cleaned_doi else None
                s2_paper_id = None
                if lookup_id:
                    s2_resp = client.get(
                        f"{SEMANTIC_SCHOLAR_BASE_URL}/paper/{lookup_id}",
                        params={"fields": "paperId,title,authors,year,venue,citationCount,referenceCount,externalIds,url"},
                    )
                    if s2_resp.status_code == 200:
                        root_work = s2_resp.json()
                        s2_paper_id = root_work.get("paperId")
                elif cleaned_title:
                    s2_search = client.get(
                        f"{SEMANTIC_SCHOLAR_BASE_URL}/paper/search",
                        params={"query": cleaned_title, "limit": 1, "fields": "paperId,title,authors,year,venue,citationCount,referenceCount,externalIds,url"},
                    )
                    if s2_search.status_code == 200:
                        hits = s2_search.json().get("data") or []
                        if hits:
                            root_work = hits[0]
                            s2_paper_id = root_work.get("paperId")

                if s2_paper_id:
                    source_used = "Semantic Scholar"
                    cit_resp = client.get(
                        f"{SEMANTIC_SCHOLAR_BASE_URL}/paper/{s2_paper_id}/citations",
                        params={"fields": "paperId,title,authors,year,venue,citationCount,url", "limit": 12},
                    )
                    if cit_resp.status_code == 200:
                        for entry in cit_resp.json().get("data") or []:
                            cp = entry.get("citingPaper") if isinstance(entry, dict) else None
                            if isinstance(cp, dict) and cp.get("title"):
                                incoming.append({
                                    "id": cp.get("paperId") or cp.get("title"),
                                    "title": cp.get("title"),
                                    "authors": [a.get("name") for a in (cp.get("authors") or []) if a.get("name")],
                                    "year": cp.get("year"),
                                    "venue": cp.get("venue") or "Academic Publication",
                                    "citations": cp.get("citationCount") or 0,
                                    "doi": None,
                                    "paper_url": cp.get("url"),
                                })

                    ref_resp = client.get(
                        f"{SEMANTIC_SCHOLAR_BASE_URL}/paper/{s2_paper_id}/references",
                        params={"fields": "paperId,title,authors,year,venue,citationCount,url", "limit": 12},
                    )
                    if ref_resp.status_code == 200:
                        for entry in ref_resp.json().get("data") or []:
                            rp = entry.get("citedPaper") if isinstance(entry, dict) else None
                            if isinstance(rp, dict) and rp.get("title"):
                                outgoing.append({
                                    "id": rp.get("paperId") or rp.get("title"),
                                    "title": rp.get("title"),
                                    "authors": [a.get("name") for a in (rp.get("authors") or []) if a.get("name")],
                                    "year": rp.get("year"),
                                    "venue": rp.get("venue") or "Academic Publication",
                                    "citations": rp.get("citationCount") or 0,
                                    "doi": None,
                                    "paper_url": rp.get("url"),
                                })
            except Exception as error:
                logger.warning("Semantic Scholar citation lookup failed: %s", type(error).__name__)
                warnings.append("Semantic Scholar citation lookup is temporarily unavailable.")

    if root_work is None:
        return {
            "found": False,
            "source": source_used,
            "paper": {
                "title": cleaned_title,
                "doi": cleaned_doi,
                "citation_count": None,
                "reference_count": None,
            },
            "incoming_citations": [],
            "outgoing_references": [],
            "warnings": warnings or ["No matching indexed publication found on OpenAlex or Semantic Scholar."],
            "cached": False,
        }

    normalized_root = (
        _normalize_openalex_work(root_work)
        if source_used == "OpenAlex"
        else _normalize_s2_paper(root_work)
    )
    payload = {
        "found": True,
        "source": source_used,
        "paper": {
            "title": (normalized_root or {}).get("title") or cleaned_title,
            "authors": (normalized_root or {}).get("authors") or [],
            "year": (normalized_root or {}).get("publication_year"),
            "venue": (normalized_root or {}).get("journal"),
            "doi": (normalized_root or {}).get("doi") or cleaned_doi,
            "paper_url": (normalized_root or {}).get("paper_url"),
            "citation_count": (normalized_root or {}).get("citations") or 0,
            "reference_count": (normalized_root or {}).get("reference_count") or len(outgoing),
        },
        "incoming_citations": incoming,
        "outgoing_references": outgoing,
        "warnings": warnings,
        "cached": False,
    }
    discovery_cache.set(cache_key, payload)
    return payload
