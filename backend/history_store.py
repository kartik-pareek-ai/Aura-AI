"""Anonymous-workspace history persistence for Aura AI.

Stdlib sqlite3 only — no ORM, no accounts. Each browser generates a random
workspace id (kept in localStorage) and sends it as X-Workspace-Id; events are
namespaced by that id so zero-signup usability is preserved.

Stores bounded JSON payloads (resume analyses, JD reports, interview results)
with a per-workspace cap so the DB stays small.
"""

import json
import logging
import os
import re
import sqlite3
import threading
import time
from pathlib import Path

logger = logging.getLogger("aura.history")

DB_PATH = os.environ.get(
    "AURA_DB_PATH",
    str(Path(__file__).parent / "database" / "history.db"),
)

ALLOWED_KINDS = {"resume_analysis", "jd_analysis", "interview_session", "roadmap_plan"}
MAX_PAYLOAD_BYTES = 16 * 1024
MAX_EVENTS_PER_WORKSPACE = 50
MAX_LIST_LIMIT = 100

_WS_RE = re.compile(r"^[A-Za-z0-9_-]{8,64}$")

_init_lock = threading.Lock()
_initialized = False


def valid_workspace_id(workspace_id) -> bool:
    return isinstance(workspace_id, str) and bool(_WS_RE.match(workspace_id))


def _ensure_db():
    global _initialized
    if _initialized:
        return
    with _init_lock:
        if _initialized:
            return
        Path(DB_PATH).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(DB_PATH, timeout=10)
        try:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS history_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    workspace_id TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    created_at REAL NOT NULL
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_history_ws_kind "
                "ON history_events (workspace_id, kind, created_at DESC)"
            )
            conn.commit()
        finally:
            conn.close()
        _initialized = True


def _connect() -> sqlite3.Connection:
    _ensure_db()
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def record_event(workspace_id: str, kind: str, payload: dict) -> int:
    """Insert one event; returns its row id. Raises ValueError on bad input."""
    if not isinstance(kind, str) or kind not in ALLOWED_KINDS:
        raise ValueError(f"Unknown history kind: {kind}")
    if not isinstance(payload, dict):
        raise ValueError("payload must be an object")
    payload_json = json.dumps(payload, ensure_ascii=False)
    if len(payload_json.encode("utf-8")) > MAX_PAYLOAD_BYTES:
        raise ValueError("payload too large")

    now = time.time()
    conn = _connect()
    try:
        cur = conn.execute(
            "INSERT INTO history_events (workspace_id, kind, payload, created_at) VALUES (?, ?, ?, ?)",
            (workspace_id, kind, payload_json, now),
        )
        event_id = cur.lastrowid
        # Keep only the newest MAX_EVENTS_PER_WORKSPACE rows per workspace
        conn.execute(
            """
            DELETE FROM history_events
            WHERE workspace_id = ? AND id NOT IN (
                SELECT id FROM history_events
                WHERE workspace_id = ?
                ORDER BY created_at DESC, id DESC
                LIMIT ?
            )
            """,
            (workspace_id, workspace_id, MAX_EVENTS_PER_WORKSPACE),
        )
        conn.commit()
        return event_id
    finally:
        conn.close()


def list_events(workspace_id: str, kind: str = None, limit: int = 50) -> list:
    """Return newest-first events for a workspace, optionally filtered by kind."""
    limit = max(1, min(int(limit or 50), MAX_LIST_LIMIT))
    conn = _connect()
    try:
        if kind and kind in ALLOWED_KINDS:
            rows = conn.execute(
                "SELECT id, kind, payload, created_at FROM history_events "
                "WHERE workspace_id = ? AND kind = ? "
                "ORDER BY created_at DESC, id DESC LIMIT ?",
                (workspace_id, kind, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, kind, payload, created_at FROM history_events "
                "WHERE workspace_id = ? "
                "ORDER BY created_at DESC, id DESC LIMIT ?",
                (workspace_id, limit),
            ).fetchall()
        events = []
        for row in rows:
            try:
                payload = json.loads(row["payload"])
            except Exception:
                payload = {}
            events.append({
                "id": row["id"],
                "kind": row["kind"],
                "payload": payload,
                "created_at": row["created_at"],
            })
        return events
    finally:
        conn.close()


def clear_workspace(workspace_id: str) -> int:
    """Delete all events for a workspace; returns rows removed."""
    conn = _connect()
    try:
        cur = conn.execute(
            "DELETE FROM history_events WHERE workspace_id = ?", (workspace_id,)
        )
        conn.commit()
        return cur.rowcount
    finally:
        conn.close()
