import logging
import re

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from rate_limiter import rate_limit
from supabase_client import (
    AuthenticatedUser,
    SupabaseConfigurationError,
    create_supabase_client,
    extract_response_data,
    get_current_user,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=200)
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=6, max_length=256)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Full name cannot be blank.")
        return stripped

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        stripped = value.strip().lower()
        if not _EMAIL_RE.match(stripped):
            raise ValueError("Please provide a valid email address.")
        return stripped


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=256)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        stripped = value.strip().lower()
        if not _EMAIL_RE.match(stripped):
            raise ValueError("Please provide a valid email address.")
        return stripped


class UserProfileResponse(BaseModel):
    id: str
    email: str | None = None
    full_name: str | None = None


class RegisterResponse(BaseModel):
    message: str
    user: UserProfileResponse
    access_token: str | None = None
    refresh_token: str | None = None
    token_type: str = "bearer"
    email_confirmation_required: bool = False


class LoginResponse(BaseModel):
    message: str
    access_token: str
    refresh_token: str | None = None
    token_type: str = "bearer"
    user: UserProfileResponse


def _fetch_profile_name(user_id: str, access_token: str | None) -> str | None:
    if not access_token:
        return None
    try:
        client = create_supabase_client(access_token=access_token)
        response = (
            client.table("profiles")
            .select("full_name")
            .eq("id", user_id)
            .execute()
        )
        rows = extract_response_data(response)
        if rows and isinstance(rows[0].get("full_name"), str):
            return rows[0]["full_name"]
    except Exception:
        return None
    return None


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(rate_limit("auth", default_limit=25))])
def register(payload: RegisterRequest):
    try:
        client = create_supabase_client()
        response = client.auth.sign_up({
            "email": payload.email,
            "password": payload.password,
            "options": {
                "data": {
                    "full_name": payload.full_name,
                }
            },
        })
    except SupabaseConfigurationError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from None
    except Exception as error:
        logger.warning(
            "Registration failed",
            extra={"event": "auth_register_failed", "error_category": type(error).__name__},
        )
        detail = str(error) or "Unable to register user."
        status_code = (
            status.HTTP_409_CONFLICT
            if "already" in detail.lower() or "registered" in detail.lower()
            else status.HTTP_400_BAD_REQUEST
        )
        raise HTTPException(status_code=status_code, detail=detail) from None

    user = getattr(response, "user", None)
    if user is None or not getattr(user, "id", None):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Registration did not return a user account.",
        )

    session = getattr(response, "session", None)
    access_token = getattr(session, "access_token", None) if session else None
    refresh_token = getattr(session, "refresh_token", None) if session else None

    return RegisterResponse(
        message="Registration successful.",
        user=UserProfileResponse(
            id=str(user.id),
            email=getattr(user, "email", payload.email),
            full_name=payload.full_name,
        ),
        access_token=access_token,
        refresh_token=refresh_token,
        email_confirmation_required=session is None,
    )


@router.post("/login", response_model=LoginResponse, dependencies=[Depends(rate_limit("auth", default_limit=25))])
def login(payload: LoginRequest):
    try:
        client = create_supabase_client()
        response = client.auth.sign_in_with_password({
            "email": payload.email,
            "password": payload.password,
        })
    except SupabaseConfigurationError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from None
    except Exception as error:
        logger.warning(
            "Login failed",
            extra={"event": "auth_login_failed", "error_category": type(error).__name__},
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        ) from None

    user = getattr(response, "user", None)
    session = getattr(response, "session", None)
    access_token = getattr(session, "access_token", None) if session else None
    if user is None or not getattr(user, "id", None) or not access_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    metadata = getattr(user, "user_metadata", None) or {}
    meta_name = metadata.get("full_name") if isinstance(metadata, dict) else None
    profile_name = _fetch_profile_name(str(user.id), access_token) or meta_name

    return LoginResponse(
        message="Login successful.",
        access_token=access_token,
        refresh_token=getattr(session, "refresh_token", None),
        user=UserProfileResponse(
            id=str(user.id),
            email=getattr(user, "email", payload.email),
            full_name=profile_name,
        ),
    )


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=2000)


class ProfileUpdateRequest(BaseModel):
    full_name: str = Field(min_length=1, max_length=200)

    @field_validator("full_name")
    @classmethod
    def validate_full_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Full name cannot be blank.")
        return stripped


@router.get("/me", response_model=UserProfileResponse)
def get_me(current_user: AuthenticatedUser = Depends(get_current_user)):
    profile_name = _fetch_profile_name(current_user.id, current_user.access_token)
    return UserProfileResponse(
        id=current_user.id,
        email=current_user.email,
        full_name=profile_name or current_user.full_name,
    )


@router.put("/me", response_model=UserProfileResponse)
def update_me(
    payload: ProfileUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    try:
        client = create_supabase_client(access_token=current_user.access_token)
        try:
            client.table("profiles").upsert({
                "id": current_user.id,
                "email": current_user.email,
                "full_name": payload.full_name,
            }).execute()
        except Exception:
            # Profiles table may not exist on older setups; fall back to auth metadata update
            pass
        try:
            client.auth.update_user({"data": {"full_name": payload.full_name}})
        except Exception:
            pass
        return UserProfileResponse(
            id=current_user.id,
            email=current_user.email,
            full_name=payload.full_name,
        )
    except SupabaseConfigurationError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from None


@router.post("/refresh", response_model=LoginResponse)
def refresh_session(payload: RefreshRequest):
    try:
        client = create_supabase_client()
        response = client.auth.refresh_session(payload.refresh_token.strip())
    except SupabaseConfigurationError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from None
    except Exception as error:
        logger.warning(
            "Session refresh failed",
            extra={"event": "auth_refresh_failed", "error_category": type(error).__name__},
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
        ) from None

    user = getattr(response, "user", None)
    session = getattr(response, "session", None)
    access_token = getattr(session, "access_token", None) if session else None
    if user is None or not getattr(user, "id", None) or not access_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in again.",
        )

    metadata = getattr(user, "user_metadata", None) or {}
    meta_name = metadata.get("full_name") if isinstance(metadata, dict) else None
    profile_name = _fetch_profile_name(str(user.id), access_token) or meta_name

    return LoginResponse(
        message="Session refreshed successfully.",
        access_token=access_token,
        refresh_token=getattr(session, "refresh_token", payload.refresh_token),
        user=UserProfileResponse(
            id=str(user.id),
            email=getattr(user, "email", None),
            full_name=profile_name,
        ),
    )


@router.post("/logout")
def logout(current_user: AuthenticatedUser = Depends(get_current_user)):
    try:
        client = create_supabase_client(access_token=current_user.access_token)
        client.auth.sign_out()
    except Exception:
        # Token revocation is best-effort; client clears stored session.
        pass
    return {"message": "Signed out successfully."}
