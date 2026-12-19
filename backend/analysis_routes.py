import hashlib
import json
import logging
import threading
from collections import OrderedDict

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from gemini_service import (
    GeminiAnalysisError,
    GeminiAuthenticationError,
    GeminiOutputError,
    GeminiUnavailableError,
    analyze_research_paper,
    analyze_research_paper_stream,
)
from rate_limiter import rate_limit
from supabase_client import AuthenticatedUser, get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/analysis",
    tags=["AI Research Analysis"]
)

_ANALYSIS_CACHE = OrderedDict()
_CACHE_LOCK = threading.Lock()
_CACHE_LIMIT = 32


class PaperPage(BaseModel):
    page_number: int = Field(gt=0)
    text: str = Field(min_length=1)


class AnalysisRequest(BaseModel):
    paper_text: str = Field(min_length=1, max_length=2_000_000)
    pages: list[PaperPage] | None = Field(default=None, max_length=20_000)


def _cache_key(request):
    content = {
        "paper_text": request.paper_text,
        "pages": (
            [page.model_dump() for page in request.pages]
            if request.pages else None
        ),
    }
    encoded = json.dumps(
        content, sort_keys=True, ensure_ascii=False
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


@router.post("/", dependencies=[Depends(rate_limit("analysis", default_limit=20))])
def analyze_paper(
    request: AnalysisRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    key = _cache_key(request)

    with _CACHE_LOCK:
        cached = _ANALYSIS_CACHE.get(key)
        if cached is not None:
            _ANALYSIS_CACHE.move_to_end(key)
            return {
                "message": "Cached research paper analysis retrieved successfully",
                "analysis": cached,
            }

    try:
        result = analyze_research_paper(
            request.paper_text,
            [page.model_dump() for page in request.pages]
            if request.pages else None,
        )

        with _CACHE_LOCK:
            _ANALYSIS_CACHE[key] = result
            _ANALYSIS_CACHE.move_to_end(key)

            while len(_ANALYSIS_CACHE) > _CACHE_LIMIT:
                _ANALYSIS_CACHE.popitem(last=False)

        return {
            "message": "Research paper analyzed successfully",
            "analysis": result
        }

    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    except GeminiUnavailableError as error:
        logger.error("Analysis request failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail=str(error)) from None

    except (GeminiAuthenticationError, GeminiOutputError) as error:
        logger.error("Analysis request failed: %s", type(error).__name__)
        raise HTTPException(status_code=502, detail=str(error)) from None

    except GeminiAnalysisError:
        logger.error("Analysis request failed: GeminiAnalysisError")
        raise HTTPException(
            status_code=502,
            detail="AI analysis failed. Please try again later."
        ) from None


def _sse_event(payload: dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


@router.post("/stream", dependencies=[Depends(rate_limit("analysis", default_limit=20))])
def stream_analyze_paper(
    request: AnalysisRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    key = _cache_key(request)

    def event_generator():
        with _CACHE_LOCK:
            cached = _ANALYSIS_CACHE.get(key)
            if cached is not None:
                _ANALYSIS_CACHE.move_to_end(key)
                yield _sse_event({
                    "type": "complete",
                    "stage": "complete",
                    "percent": 100,
                    "message": "Cached research paper analysis retrieved successfully.",
                    "analysis": cached,
                    "cached": True,
                })
                return

        try:
            pages_payload = [page.model_dump() for page in request.pages] if request.pages else None
            for event in analyze_research_paper_stream(request.paper_text, pages_payload):
                if event.get("type") == "complete" and event.get("analysis"):
                    with _CACHE_LOCK:
                        _ANALYSIS_CACHE[key] = event["analysis"]
                        _ANALYSIS_CACHE.move_to_end(key)
                        while len(_ANALYSIS_CACHE) > _CACHE_LIMIT:
                            _ANALYSIS_CACHE.popitem(last=False)
                yield _sse_event(event)
        except ValueError as error:
            yield _sse_event({"type": "error", "detail": str(error), "status_code": 400})
        except (GeminiUnavailableError, GeminiAuthenticationError, GeminiOutputError) as error:
            logger.error("Streaming analysis failed: %s", type(error).__name__)
            yield _sse_event({"type": "error", "detail": str(error), "status_code": 502})
        except GeminiAnalysisError:
            logger.error("Streaming analysis failed: GeminiAnalysisError")
            yield _sse_event({
                "type": "error",
                "detail": "AI analysis failed. Please try again later.",
                "status_code": 502,
            })

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )