import math
import os
import threading
import time
from collections import deque

from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter keyed by scope + client identifier."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}

    def check(self, key: str, limit: int, window_seconds: float = 60.0) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                retry_after = max(1, math.ceil(window_seconds - (now - bucket[0])))
                return False, retry_after
            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = SlidingWindowRateLimiter()


def _client_key(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        ip = forwarded.split(",")[0].strip()
        if ip:
            return ip
    client = getattr(request, "client", None)
    host = getattr(client, "host", None)
    return str(host or "unknown")


def rate_limit(scope: str, *, default_limit: int, window_seconds: float = 60.0):
    """FastAPI dependency enforcing a per-IP rate limit on expensive or sensitive routes."""

    env_name = f"RATE_LIMIT_{scope.upper()}_PER_MIN"

    def _dependency(request: Request) -> None:
        if os.getenv("DISABLE_RATE_LIMITING", "").strip().lower() == "true":
            return
        raw_limit = os.getenv(env_name, "").strip()
        try:
            limit = int(raw_limit) if raw_limit else default_limit
        except ValueError:
            limit = default_limit
        if limit <= 0:
            return

        key = f"{scope}:{_client_key(request)}"
        allowed, retry_after = rate_limiter.check(key, limit=limit, window_seconds=window_seconds)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Rate limit exceeded for {scope}. Please retry in {retry_after} second(s).",
                headers={"Retry-After": str(retry_after)},
            )

    return _dependency
