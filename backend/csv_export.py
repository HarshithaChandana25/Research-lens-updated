
import csv
import io
from typing import Any

from paper_manager import get_user_papers
from supabase_client import (
    DatabaseOperationError,
    create_supabase_client,
    extract_response_data,
)

DEFAULT_CSV_FIELDS = (
    "id",
    "title",
    "abstract",
    "authors",
    "doi",
    "publication_year",
    "journal",
    "paper_url",
    "created_at",
    "saved_at",
)


def generate_user_papers_csv(user_id: str, client: Any = None) -> str:
    papers = get_user_papers(user_id, client=client)
    output = io.StringIO()
    if not papers:
        writer = csv.DictWriter(output, fieldnames=list(DEFAULT_CSV_FIELDS))
        writer.writeheader()
        return output.getvalue()

    fieldnames = list(dict.fromkeys(
        key for paper in papers for key in paper.keys()
    ))
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()
    writer.writerows(papers)
    return output.getvalue()


def export_papers_to_csv(filename: str = "research_papers.csv", client: Any = None) -> bool:
    sb = client if client is not None else create_supabase_client()
    try:
        response = sb.table("papers").select("*").execute()
    except Exception as error:
        raise DatabaseOperationError("CSV export failed.") from error

    papers = extract_response_data(response)
    if not papers:
        return False

    with open(filename, "w", newline="", encoding="utf-8") as csvfile:
        fieldnames = list(papers[0].keys())
        writer = csv.DictWriter(csvfile, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(papers)

    return True
