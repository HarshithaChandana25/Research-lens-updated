from typing import Any

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field, field_validator

from collection_manager import (
    add_paper_to_collection,
    create_collection,
    delete_collection,
    remove_paper_from_collection,
    update_collection,
    view_collections,
    view_papers_in_collection,
)
from supabase_client import (
    AuthenticatedUser,
    get_current_user,
    get_user_client,
    handle_service_error,
    validate_uuid,
)

router = APIRouter(prefix="/api/collections", tags=["Collections"])


class CollectionCreateRequest(BaseModel):
    collection_name: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=1000)

    @field_validator("collection_name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Collection name cannot be blank.")
        return stripped


class CollectionPaperRequest(BaseModel):
    paper_id: str


class CollectionUpdateRequest(BaseModel):
    collection_name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("collection_name")
    @classmethod
    def validate_optional_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("Collection name cannot be blank.")
        return stripped


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_user_collection(
    payload: CollectionCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        collection = create_collection(
            current_user.id,
            payload.collection_name,
            payload.description,
            client=client,
        )
        return {
            "message": "Collection created successfully.",
            "collection": collection,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/")
def list_user_collections(
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    try:
        collections = view_collections(current_user.id, client=client)
        return {
            "collections": collections,
            "total": len(collections),
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.post("/{collection_id}/papers", status_code=status.HTTP_201_CREATED)
def add_paper(
    collection_id: str,
    payload: CollectionPaperRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_collection_id = validate_uuid(collection_id, "collection_id")
    valid_paper_id = validate_uuid(payload.paper_id, "paper_id")
    try:
        entry = add_paper_to_collection(
            valid_collection_id,
            valid_paper_id,
            user_id=current_user.id,
            client=client,
        )
        return {
            "message": "Paper added to collection successfully.",
            "entry": entry,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/{collection_id}/papers")
def list_collection_papers(
    collection_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_collection_id = validate_uuid(collection_id, "collection_id")
    try:
        items = view_papers_in_collection(
            valid_collection_id,
            user_id=current_user.id,
            client=client,
        )
        return {
            "collection_id": valid_collection_id,
            "papers": items,
            "total": len(items),
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.delete("/{collection_id}/papers/{paper_id}")
def remove_paper(
    collection_id: str,
    paper_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_collection_id = validate_uuid(collection_id, "collection_id")
    valid_paper_id = validate_uuid(paper_id, "paper_id")
    try:
        removed = remove_paper_from_collection(
            valid_collection_id,
            valid_paper_id,
            user_id=current_user.id,
            client=client,
        )
        return {
            "message": "Paper removed from collection successfully.",
            "removed": removed,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.put("/{collection_id}")
def rename_user_collection(
    collection_id: str,
    payload: CollectionUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_collection_id = validate_uuid(collection_id, "collection_id")
    try:
        updated = update_collection(
            current_user.id,
            valid_collection_id,
            collection_name=payload.collection_name,
            description=payload.description,
            client=client,
        )
        return {
            "message": "Collection updated successfully.",
            "collection": updated,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.delete("/{collection_id}")
def remove_user_collection(
    collection_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_collection_id = validate_uuid(collection_id, "collection_id")
    try:
        deleted = delete_collection(current_user.id, valid_collection_id, client=client)
        return {
            "message": "Collection deleted successfully.",
            "deleted": deleted,
        }
    except Exception as error:
        raise handle_service_error(error) from None
