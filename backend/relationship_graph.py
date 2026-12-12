from typing import Any

import networkx as nx

from paper_manager import get_user_papers
from relationship_manager import view_relationships


def build_relationship_graph_json(
    user_id: str,
    client: Any = None,
) -> dict[str, Any]:
    """Build a JSON-serializable knowledge graph of the user's papers and relationships."""
    user_papers = get_user_papers(user_id, client=client)
    papers_by_id = {paper["id"]: paper for paper in user_papers}
    relationships = view_relationships(user_id=user_id, client=client)

    graph = nx.DiGraph()
    for paper_id, paper in papers_by_id.items():
        graph.add_node(
            paper_id,
            label=paper.get("title") or "Untitled Paper",
            authors=paper.get("authors") or [],
            publication_year=paper.get("publication_year"),
            journal=paper.get("journal"),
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

    return {
        "nodes": nodes,
        "edges": edges,
        "node_count": len(nodes),
        "edge_count": len(edges),
    }


def get_relationship_graph(user_id: str | None = None, client: Any = None):
    if user_id is not None:
        return build_relationship_graph_json(user_id, client=client)
    return view_relationships(client=client)
