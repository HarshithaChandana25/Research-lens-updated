from typing import Any

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field, field_validator

from note_manager import add_note, delete_note, update_note, view_notes
from supabase_client import (
    AuthenticatedUser,
    get_current_user,
    get_user_client,
    handle_service_error,
    validate_uuid,
)

router = APIRouter(prefix="/api/notes", tags=["Research Notes"])


class NoteCreateRequest(BaseModel):
    paper_id: str
    note_title: str = Field(min_length=1, max_length=300)
    note_content: str = Field(min_length=1, max_length=50_000)

    @field_validator("note_title", "note_content")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be blank.")
        return stripped


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_note(
    payload: NoteCreateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_paper_id = validate_uuid(payload.paper_id, "paper_id")
    try:
        note = add_note(
            current_user.id,
            valid_paper_id,
            payload.note_title,
            payload.note_content,
            client=client,
        )
        return {
            "message": "Research note created successfully.",
            "note": note,
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.get("/")
def list_notes(
    paper_id: str | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_paper_id = validate_uuid(paper_id, "paper_id") if paper_id is not None else None
    try:
        notes = view_notes(current_user.id, paper_id=valid_paper_id, client=client)
        return {
            "notes": notes,
            "total": len(notes),
        }
    except Exception as error:
        raise handle_service_error(error) from None


@router.delete("/{note_id}")
def remove_note(
    note_id: str,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_note_id = validate_uuid(note_id, "note_id")
    try:
        deleted = delete_note(current_user.id, valid_note_id, client=client)
        return {
            "message": "Research note deleted successfully.",
            "deleted": deleted,
        }
    except Exception as error:
        raise handle_service_error(error) from None


class NoteUpdateRequest(BaseModel):
    note_title: str | None = Field(default=None, min_length=1, max_length=300)
    note_content: str | None = Field(default=None, min_length=1, max_length=50_000)

    @field_validator("note_title", "note_content")
    @classmethod
    def validate_optional_non_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("Field cannot be blank.")
        return stripped


@router.put("/{note_id}")
def edit_note(
    note_id: str,
    payload: NoteUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    client: Any = Depends(get_user_client),
):
    valid_note_id = validate_uuid(note_id, "note_id")
    try:
        note = update_note(
            current_user.id,
            valid_note_id,
            note_title=payload.note_title,
            note_content=payload.note_content,
            client=client,
        )
        return {
            "message": "Research note updated successfully.",
            "note": note,
        }
    except Exception as error:
        raise handle_service_error(error) from None
