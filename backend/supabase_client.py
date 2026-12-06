import logging
import os
import uuid
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from supabase import Client, ClientOptions, create_client

logger = logging.getLogger(__name__)

_ENV_PATH = Path(__file__).resolve().parent / ".env"
_bearer_scheme = HTTPBearer(auto_error=False)


class SupabaseConfigurationError(RuntimeError):
    """Raised when SUPABASE_URL or SUPABASE_KEY is missing or invalid."""


class SupabaseAuthError(RuntimeError):
    """Raised when Supabase authentication fails or a token is invalid."""


class DatabaseOperationError(RuntimeError):
    """Raised when a Supabase database query or mutation fails."""


class ResourceNotFoundError(LookupError):
    """Raised when a requested resource does not exist or is not owned by user."""


class AuthenticatedUser(BaseModel):
    id: str
    email: str | None = None
    full_name: str | None = None
    access_token: str


def _env_str(name: str) -> str:
    load_dotenv(dotenv_path=_ENV_PATH, override=False)
    value = os.getenv(name)
    return value.strip() if isinstance(value, str) else ""


_PLACEHOLDER_SUPABASE_URLS = {"https://your-project-id.supabase.co"}
_PLACEHOLDER_SUPABASE_KEYS = {"your_supabase_anon_or_service_key_here"}


def get_supabase_credentials() -> tuple[str, str]:
    url = _env_str("SUPABASE_URL")
    key = _env_str("SUPABASE_KEY")
    if (
        not url
        or not key
        or url.lower() in _PLACEHOLDER_SUPABASE_URLS
        or key.lower() in _PLACEHOLDER_SUPABASE_KEYS
    ):
        raise SupabaseConfigurationError(
            "Supabase is not configured. Set SUPABASE_URL and SUPABASE_KEY in backend/.env."
        )
    return url, key


def create_supabase_client(access_token: str | None = None) -> Client:
    """Create a stateless Supabase client without shared mutable auth state."""
    url, key = get_supabase_credentials()
    headers: dict[str, str] = {}
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"
    options = ClientOptions(
        auto_refresh_token=False,
        persist_session=False,
        headers=headers,
    )
    try:
        return create_client(url, key, options=options)
    except Exception as error:
        logger.error(
            "Failed to initialize Supabase client",
            extra={
                "event": "supabase_client_init_failed",
                "error_category": type(error).__name__,
            },
        )
        raise SupabaseConfigurationError(
            "Unable to initialize Supabase client. Verify SUPABASE_URL and SUPABASE_KEY."
        ) from None


def validate_uuid(value: str, field_name: str = "id") -> str:
    try:
        return str(uuid.UUID(str(value).strip()))
    except (ValueError, AttributeError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid {field_name}: must be a valid UUID.",
        ) from None


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials.strip()
    try:
        client = create_supabase_client()
        user_response = client.auth.get_user(token)
    except SupabaseConfigurationError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from None
    except Exception as error:
        logger.warning(
            "Token verification failed",
            extra={
                "event": "auth_token_invalid",
                "error_category": type(error).__name__,
            },
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from None

    user = getattr(user_response, "user", None)
    if user is None or not getattr(user, "id", None):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    metadata = getattr(user, "user_metadata", None) or {}
    full_name = metadata.get("full_name") if isinstance(metadata, dict) else None
    return AuthenticatedUser(
        id=str(user.id),
        email=getattr(user, "email", None),
        full_name=full_name,
        access_token=token,
    )


def get_user_client(
    current_user: AuthenticatedUser = Depends(get_current_user),
) -> Client:
    try:
        return create_supabase_client(access_token=current_user.access_token)
    except SupabaseConfigurationError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(error),
        ) from None


def handle_service_error(error: Exception) -> HTTPException:
    if isinstance(error, HTTPException):
        return error
    if isinstance(error, SupabaseConfigurationError):
        return HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(error))
    if isinstance(error, SupabaseAuthError):
        return HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(error))
    if isinstance(error, ResourceNotFoundError):
        return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(error))
    if isinstance(error, ValueError):
        return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))
    if isinstance(error, DatabaseOperationError):
        return HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(error))
    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="An unexpected backend error occurred.",
    )


def extract_response_data(response: Any) -> list[dict[str, Any]]:
    data = getattr(response, "data", None)
    if data is None:
        return []
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        return [data]
    return []
