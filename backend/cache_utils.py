import threading
import time
from typing import Any


class TTLCache:
    """Thread-safe in-memory TTL cache with bounded size."""

    def __init__(self, max_items: int = 256, default_ttl_seconds: float = 30.0):
        self._max_items = max_items
        self._default_ttl = default_ttl_seconds
        self._lock = threading.Lock()
        self._data: dict[str, tuple[float, Any]] = {}

    def get(self, key: str) -> Any | None:
        now = time.monotonic()
        with self._lock:
            entry = self._data.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if now >= expires_at:
                self._data.pop(key, None)
                return None
            return value

    def set(self, key: str, value: Any, ttl_seconds: float | None = None) -> None:
        ttl = self._default_ttl if ttl_seconds is None else ttl_seconds
        expires_at = time.monotonic() + ttl
        with self._lock:
            if len(self._data) >= self._max_items and key not in self._data:
                oldest_key = min(self._data, key=lambda k: self._data[k][0])
                self._data.pop(oldest_key, None)
            self._data[key] = (expires_at, value)

    def invalidate_prefix(self, prefix: str) -> None:
        with self._lock:
            keys = [k for k in self._data if k.startswith(prefix)]
            for key in keys:
                self._data.pop(key, None)

    def clear(self) -> None:
        with self._lock:
            self._data.clear()


workspace_cache = TTLCache(max_items=512, default_ttl_seconds=15.0)
discovery_cache = TTLCache(max_items=256, default_ttl_seconds=300.0)


def invalidate_user_workspace(user_id: str) -> None:
    if user_id:
        workspace_cache.invalidate_prefix(f"user:{user_id}:")
