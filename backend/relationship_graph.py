import re
from typing import Any

import networkx as nx

from paper_manager import get_user_papers
from relationship_manager import view_relationships
from supabase_client import create_supabase_client, extract_response_data

_UNKNOWN_VALS = {"", "unable to assess", "not found", "n/a", "none", "unknown"}


def _short_terms(raw_value: Any) -> list[str]:
    if not isinstance(raw_value, str):
        return []
    cleaned = raw_value.strip()
    if cleaned.casefold() in _UNKNOWN_VALS:
        return []
    parts = [p.strip() for p in re.split(r"[,;\n]+", cleaned) if p.strip()]
    out: list[str] = []
    for part in parts:
        if part.casefold() in _UNKNOWN_VALS:
            continue
        if len(part) <= 48:
            out.append(part)
        if len(out) >= 3:
            break
    if not out and len(cleaned) <= 48:
        out.append(cleaned)
    return out


def build_relationship_graph_json(
    user_id: str,
    client: Any = None,
) -> dict[str, Any]:
    """Build a JSON-serializable knowledge graph of the user's papers, relationships, and verified metadata entities."""
    sb = client if client is not None else create_supabase_client()
    user_papers = get_user_papers(user_id, client=sb)
    papers_by_id = {paper["id"]: paper for paper in user_papers}
    relationships = view_relationships(
        user_id=user_id,
        user_paper_ids=set(papers_by_id.keys()),
        client=sb,
    )

    analyses_by_paper: dict[str, dict[str, Any]] = {}
    try:
        resp = sb.table("analyses").select("*").eq("user_id", user_id).execute()
        for row in extract_response_data(resp):
            pid = row.get("paper_id")
            if pid and pid not in analyses_by_paper:
                analyses_by_paper[pid] = row
    except Exception:
        analyses_by_paper = {}

    graph = nx.DiGraph()
    for paper_id, paper in papers_by_id.items():
        graph.add_node(
            paper_id,
            label=paper.get("title") or "Untitled Paper",
            authors=paper.get("authors") or [],
            publication_year=paper.get("publication_year"),
            journal=paper.get("journal"),
            node_type="paper",
        )

    for rel in relationships:
        source_id = rel.get("source_paper_id")
        target_id = rel.get("target_paper_id")
        if source_id in papers_by_id and target_id in papers_by_id:
            graph.add_edge(
                source_id,
                target_id,
                id=rel.get("id"),
                relationship_type=rel.get("relationship_type"),
                description=rel.get("description") or "",
            )

    nodes = [
        {
            "id": node_id,
            "node_type": "paper",
            "label": attrs.get("label", "Untitled Paper"),
            "authors": attrs.get("authors", []),
            "publication_year": attrs.get("publication_year"),
            "journal": attrs.get("journal"),
        }
        for node_id, attrs in graph.nodes(data=True)
    ]
    edges = [
        {
            "id": attrs.get("id"),
            "source": source,
            "target": target,
            "relationship_type": attrs.get("relationship_type"),
            "description": attrs.get("description", ""),
        }
        for source, target, attrs in graph.edges(data=True)
    ]

    # Build verified metadata entity nodes (authors, venues, algorithms, datasets) without inventing links
    entity_nodes_map: dict[str, dict[str, Any]] = {}
    entity_edges: list[dict[str, Any]] = []

    def add_entity(entity_type: str, label: str, paper_id: str, rel_label: str) -> None:
        key = f"{entity_type}:{label.casefold()}"
        if key not in entity_nodes_map:
            entity_nodes_map[key] = {
                "id": key,
                "node_type": entity_type,
                "label": label,
            }
        entity_edges.append({
            "id": f"ent-{paper_id}-{key}",
            "source": paper_id,
            "target": key,
            "relationship_type": rel_label,
            "description": f"Verified {entity_type} metadata from saved record",
        })

    for paper_id, paper in papers_by_id.items():
        authors = paper.get("authors") or []
        if isinstance(authors, list):
            for author in authors[:4]:
                if isinstance(author, str) and author.strip():
                    add_entity("author", author.strip(), paper_id, "Authored by")
        journal = paper.get("journal")
        if isinstance(journal, str) and journal.strip() and journal.strip().casefold() not in _UNKNOWN_VALS:
            add_entity("venue", journal.strip(), paper_id, "Published in")

        analysis = analyses_by_paper.get(paper_id)
        if analysis:
            for alg in _short_terms(analysis.get("algorithms_models") or analysis.get("algorithms")):
                add_entity("methodology", alg, paper_id, "Uses algorithm/method")
            for ds in _short_terms(analysis.get("dataset") or analysis.get("datasets")):
                add_entity("dataset", ds, paper_id, "Evaluated on")

    return {
        "nodes": nodes,
        "edges": edges,
        "node_count": len(nodes),
        "edge_count": len(edges),
        "entity_nodes": list(entity_nodes_map.values()),
        "entity_edges": entity_edges,
    }


def get_relationship_graph(user_id: str | None = None, client: Any = None):
    if user_id is not None:
        return build_relationship_graph_json(user_id, client=client)
    return view_relationships(client=client)
