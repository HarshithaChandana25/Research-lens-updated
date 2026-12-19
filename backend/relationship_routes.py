from typing import Any

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field, field_validator

from relationship_graph import build_relationship_graph_json
from relationship_manager import add_relationship, delete_relationship, view_relationships
from supabase_client import (
    AuthenticatedUser,
    get_current_user,
    get_user_client,
    handle_service_error,
    validate_uuid,
)

router = APIRouter(prefix="/api/relationships", tags=["Relationships & Knowledge Graph"])


class RelationshipCreateRequest(BaseModel):
    source_paper_id: str
    target_paper_id: str
    relationship_type: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=2000)

    @field_validator("relationship_type")
    @classmethod
    def validate_type(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Relationship type cannot be blank.")
        return stripped


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_relationship(
    payload: RelationshipCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_source = validate_uuid(payload.source_paper_id, "source_paper_id")
    valid_target = validate_uuid(payload.target_paper_id, "target_paper_id")
    try:
        relationship = add_relationship(
            valid_source,
            valid_target,
            payload.relationship_type,
            payload.description,
            user_id=current_user.id,
            client=client,
        )
        return {
            "message": "Paper relationship added successfully.",
            "relationship": relationship,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/")
def list_relationships(
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        relationships = view_relationships(user_id=current_user.id, client=client)
        return {
            "relationships": relationships,
            "total": len(relationships),
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/graph")
def get_knowledge_graph(
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        return build_relationship_graph_json(current_user.id, client=client)
    except Exception as error:
        raise handle_service_error(error) from None


@router.delete("/{relationship_id}")
def remove_relationship(
    relationship_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_rel_id = validate_uuid(relationship_id, "relationship_id")
    try:
        deleted = delete_relationship(current_user.id, valid_rel_id, client=client)
        return {
            "message": "Paper relationship deleted successfully.",
            "deleted": deleted,
        }
    except Exception as error:
        raise handle_service_error(error) from None
