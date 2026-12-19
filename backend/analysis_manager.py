from typing import Any

from cache_utils import invalidate_user_workspace
from paper_manager import ensure_user_owns_paper
from supabase_client import (
    DatabaseOperationError,
    ResourceNotFoundError,
    create_supabase_client,
    extract_response_data,
)


def _client(client: Any = None):
    return client if client is not None else create_supabase_client()


def _build_analysis_row(payload: dict[str, Any], user_id: str | None = None) -> dict[str, Any]:
    """Map full Gemini analysis fields onto the analyses table payload."""
    objectives = payload.get("research_objectives") or payload.get("objectives")
    algorithms = payload.get("algorithms_models") or payload.get("algorithms")
    dataset = payload.get("dataset") or payload.get("datasets")
    results = payload.get("results_findings") or payload.get("results")
    future_scope = payload.get("future_scope") or payload.get("future_work")

    row: dict[str, Any] = {
        "research_title": payload.get("research_title"),
        "authors": payload.get("authors", []),
        "abstract": payload.get("abstract"),
        "research_problem": payload.get("research_problem"),
        "research_objectives": objectives,
        "objectives": objectives,
        "methodology": payload.get("methodology"),
        "algorithms_models": algorithms,
        "algorithms": algorithms,
        "dataset": dataset,
        "datasets": dataset,
        "experimental_setup": payload.get("experimental_setup"),
        "evaluation_metrics": payload.get("evaluation_metrics"),
        "results_findings": results,
        "results": results,
        "limitations": payload.get("limitations"),
        "future_scope": future_scope,
        "future_work": future_scope,
        "paper_summary": payload.get("paper_summary"),
        "reproducibility_checklist": payload.get("reproducibility_checklist", []),
        "reporting_completeness": payload.get("reporting_completeness"),
        "processing_coverage": payload.get("processing_coverage"),
    }
    if user_id is not None:
        row["user_id"] = user_id
    if payload.get("paper_id") is not None:
        row["paper_id"] = payload["paper_id"]
    return row


def create_analysis(
    user_id: str,
    payload: dict[str, Any],
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    paper_id = payload.get("paper_id")
    if paper_id:
        ensure_user_owns_paper(user_id, paper_id, client=sb)

    row = _build_analysis_row(payload, user_id=user_id)
    try:
        response = sb.table("analyses").insert(row).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to save AI analysis.") from error

    rows = extract_response_data(response)
    if not rows:
        raise DatabaseOperationError("AI analysis insert did not return a record.")
    invalidate_user_workspace(user_id)
    return rows[0]


def list_analyses(
    user_id: str,
    paper_id: str | None = None,
    client: Any = None,
) -> list[dict[str, Any]]:
    sb = _client(client)
    try:
        query = sb.table("analyses").select("*").eq("user_id", user_id)
        if paper_id is not None:
            query = query.eq("paper_id", paper_id)
        response = query.order("created_at", desc=True).execute()
    except Exception as error:
        raise DatabaseOperationError("Unable to retrieve AI analyses.") from error

    return extract_response_data(response)


def get_analysis(user_id: str, analysis_id: str, client: Any = None) -> dict[str, Any]:
    sb = _client(client)
    try:
        response = (
            sb.table("analyses")
            .select("*")
            .eq("user_id", user_id)
            .eq("id", analysis_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to retrieve AI analysis.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Analysis '{analysis_id}' was not found.")
    return rows[0]


def patch_analysis(
    user_id: str,
    analysis_id: str,
    updates: dict[str, Any],
    client: Any = None,
) -> dict[str, Any]:
    sb = _client(client)
    existing = get_analysis(user_id, analysis_id, client=sb)

    merged = {**existing, **{k: v for k, v in updates.items() if v is not None}}
    row = _build_analysis_row(merged)
    try:
        response = (
            sb.table("analyses")
            .update(row)
            .eq("id", analysis_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to update AI analysis.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Analysis '{analysis_id}' was not found.")
    invalidate_user_workspace(user_id)
    return rows[0]


def save_analysis(
    user_id,
    paper_id,
    objectives,
    methodology,
    algorithms,
    datasets,
    experimental_setup,
    evaluation_metrics,
    results,
    limitations,
    future_work,
    client: Any = None,
):
    return create_analysis(
        user_id,
        {
            "paper_id": paper_id,
            "research_objectives": objectives,
            "methodology": methodology,
            "algorithms_models": algorithms,
            "dataset": datasets,
            "experimental_setup": experimental_setup,
            "evaluation_metrics": evaluation_metrics,
            "results_findings": results,
            "limitations": limitations,
            "future_scope": future_work,
        },
        client=client,
    )


def view_analyses(user_id, paper_id=None, client: Any = None):
    return list_analyses(user_id, paper_id=paper_id, client=client)


def update_analysis(
    user_id,
    analysis_id,
    objectives,
    methodology,
    algorithms,
    datasets,
    experimental_setup,
    evaluation_metrics,
    results,
    limitations,
    future_work,
    client: Any = None,
):
    return patch_analysis(
        user_id,
        analysis_id,
        {
            "research_objectives": objectives,
            "methodology": methodology,
            "algorithms_models": algorithms,
            "dataset": datasets,
            "experimental_setup": experimental_setup,
            "evaluation_metrics": evaluation_metrics,
            "results_findings": results,
            "limitations": limitations,
            "future_scope": future_work,
        },
        client=client,
    )


def delete_analysis(user_id: str, analysis_id: str, client: Any = None) -> dict[str, Any]:
    sb = _client(client)
    try:
        response = (
            sb.table("analyses")
            .delete()
            .eq("user_id", user_id)
            .eq("id", analysis_id)
            .execute()
        )
    except Exception as error:
        raise DatabaseOperationError("Unable to delete AI analysis.") from error

    rows = extract_response_data(response)
    if not rows:
        raise ResourceNotFoundError(f"Analysis '{analysis_id}' was not found.")
    invalidate_user_workspace(user_id)
    return rows[0]
