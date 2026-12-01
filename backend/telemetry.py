"""Lightweight in-memory request telemetry for Aura AI.

Thread-safe counters only — never stores request bodies or user content.
Tracks per-request latency, status codes, LLM model used, and fallback usage
so /api/metrics and structured request logs can report them.
"""

import threading
import time
from contextvars import ContextVar

_lock = threading.Lock()
_started_at = time.time()

_total_requests = 0
_error_requests = 0  # HTTP 5xx responses
_fallback_requests = 0
_latency_ms_total = 0.0
_latency_ms_count = 0
_per_endpoint = {}  # "METHOD /path" -> {"count": int, "errors": int, "latency_ms": float}

# Per-request model usage, set by groq_client when an LLM call succeeds.
_model_info: ContextVar[dict] = ContextVar("aura_model_info", default=None)


def begin_model_call():
    """Reset model info at the start of an LLM-backed request."""
    _model_info.set(None)


def record_model_usage(model: str, used_fallback: bool):
    """Record which Groq model served the request and whether fallback occurred."""
    _model_info.set({"model": model, "fallback": used_fallback})
    if used_fallback:
        global _fallback_requests
        with _lock:
            _fallback_requests += 1


def current_model_info() -> dict | None:
    return _model_info.get()


_KNOWN_METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}


def record_request(method: str, route: str, status: int, latency_ms: float):
    """Record a completed HTTP request. Status >= 500 counts as an error.

    Both `method` and `route` must be bounded identities — methods outside a
    fixed set collapse to OTHER, and routes use registered URL rules or a
    fixed "unmatched" bucket — so clients cannot grow the bucket map.
    """
    global _total_requests, _error_requests, _latency_ms_total, _latency_ms_count
    method_key = method if method in _KNOWN_METHODS else "OTHER"
    key = f"{method_key} {route}"
    is_error = status >= 500
    with _lock:
        _total_requests += 1
        _latency_ms_total += latency_ms
        _latency_ms_count += 1
        if is_error:
            _error_requests += 1
        bucket = _per_endpoint.setdefault(key, {"count": 0, "errors": 0, "latency_ms": 0.0})
        bucket["count"] += 1
        bucket["latency_ms"] += latency_ms
        if is_error:
            bucket["errors"] += 1


def snapshot() -> dict:
    """Return a thread-safe snapshot of accumulated metrics."""
    with _lock:
        endpoints = {
            k: {
                "requests": v["count"],
                "errors": v["errors"],
                "avg_latency_ms": round(v["latency_ms"] / v["count"], 1) if v["count"] else 0.0,
            }
            for k, v in sorted(_per_endpoint.items())
        }
        return {
            "uptime_seconds": round(time.time() - _started_at, 1),
            "total_requests": _total_requests,
            "error_count": _error_requests,
            "error_rate": round(_error_requests / _total_requests, 4) if _total_requests else 0.0,
            "fallback_count": _fallback_requests,
            "avg_latency_ms": round(_latency_ms_total / _latency_ms_count, 1) if _latency_ms_count else 0.0,
            "requests_by_endpoint": endpoints,
        }


def reset_for_tests():
    """Clear all counters (test helper)."""
    global _started_at, _total_requests, _error_requests, _fallback_requests
    global _latency_ms_total, _latency_ms_count
    with _lock:
        _started_at = time.time()
        _total_requests = 0
        _error_requests = 0
        _fallback_requests = 0
        _latency_ms_total = 0.0
        _latency_ms_count = 0
        _per_endpoint.clear()
    _model_info.set(None)
