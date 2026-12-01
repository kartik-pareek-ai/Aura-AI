"""Tests for streaming chat: think-tag filtering, model fallback in
ask_groq_stream, and the /api/chat/stream NDJSON endpoint."""

import json
from types import SimpleNamespace

import groq_client as gc
import app as app_module


# ---------------------------------------------------------------------------
# _filter_think_stream
# ---------------------------------------------------------------------------

def _deltas(*texts):
    return iter(texts)


def test_filter_think_stream_passes_plain_text():
    assert "".join(gc._filter_think_stream(_deltas("Hello ", "world"))) == "Hello world"


def test_filter_think_stream_strips_leading_think_block():
    chunks = ["<think>reasoning about ", "the answer</think>", "Final ", "answer"]
    assert "".join(gc._filter_think_stream(_deltas(*chunks))) == "Final answer"


def test_filter_think_stream_handles_split_tags():
    # tag split across chunk boundaries at every position
    text = "<think>hidden</think>visible"
    for i in range(1, len(text)):
        out = "".join(gc._filter_think_stream(_deltas(text[:i], text[i:])))
        assert out == "visible", f"split at {i} produced {out!r}"


def test_filter_think_stream_strips_think_after_leading_whitespace():
    assert "".join(gc._filter_think_stream(_deltas("\n<think>hid</think>", "Answer"))) == "Answer"
    # whitespace is preserved when no think tag follows it
    assert "".join(gc._filter_think_stream(_deltas("\n  Hello"))) == "\n  Hello"


def test_filter_think_stream_drops_unterminated_think():
    assert "".join(gc._filter_think_stream(_deltas("<think>never closed", " more"))) == ""


def test_filter_think_stream_flushes_partial_detect_buffer():
    # a lone '<' at EOF is not a think tag — must not be lost
    assert "".join(gc._filter_think_stream(_deltas("<"))) == "<"
    assert "".join(gc._filter_think_stream(_deltas("<thi"))) == "<thi"


# ---------------------------------------------------------------------------
# ask_groq_stream — model fallback semantics
# ---------------------------------------------------------------------------

def _chunk(text):
    return SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content=text))])


def _fake_client(create_fn):
    return SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create_fn))
    )


def _pin_model_chain(monkeypatch):
    # Distinct pinned tiers + legacy override disabled so the chain always
    # has >=2 entries regardless of ambient GROQ_* env vars.
    monkeypatch.setattr(gc, "GROQ_MODEL_DEEP", "test-deep-model")
    monkeypatch.setattr(gc, "GROQ_MODEL_FAST", "test-fast-model")
    monkeypatch.setattr(gc, "_LEGACY_MODELS_SET", False)


def test_ask_groq_stream_falls_back_before_first_token(monkeypatch):
    _pin_model_chain(monkeypatch)
    models = iter(gc._model_chain_for_task("fast"))
    first, second = next(models), next(models)

    def create(model, **kwargs):
        assert kwargs.get("stream") is True
        if model == first:
            raise Exception("429 rate_limit exceeded")
        return iter([_chunk("Hello "), _chunk("there")])

    monkeypatch.setattr(gc, "_get_groq_client", lambda: _fake_client(create))
    out = "".join(gc.ask_groq_stream("hi", task="fast"))
    assert out == "Hello there"


def test_ask_groq_stream_keeps_partial_on_midstream_failure(monkeypatch):
    _pin_model_chain(monkeypatch)
    models = iter(gc._model_chain_for_task("fast"))
    first = next(models)

    def create(model, **kwargs):
        if model == first:
            def gen():
                yield _chunk("partial ")
                raise Exception("connection reset")
            return gen()
        return iter([_chunk("SHOULD NOT APPEAR")])

    monkeypatch.setattr(gc, "_get_groq_client", lambda: _fake_client(create))
    out = "".join(gc.ask_groq_stream("hi", task="fast"))
    assert out == "partial "


def test_ask_groq_stream_returns_empty_without_client(monkeypatch):
    monkeypatch.setattr(gc, "_get_groq_client", lambda: None)
    assert list(gc.ask_groq_stream("hi")) == []


# ---------------------------------------------------------------------------
# /api/chat/stream endpoint
# ---------------------------------------------------------------------------

def _ndjson_events(res):
    return [json.loads(line) for line in res.get_data(as_text=True).splitlines() if line.strip()]


def test_chat_stream_emits_deltas_and_done(client, monkeypatch):
    def fake_stream(user_text, session_data, chat_history=None):
        session_data["profiling_complete"] = True
        for part in ("Hello ", "streamed ", "world"):
            yield part

    monkeypatch.setattr(app_module, "process_message_stream", fake_stream)
    res = client.post("/api/chat/stream", json={
        "message": "hi",
        "session_id": "sess-1",
        "session_data": {"name": "Test"},
        "chat_history": [{"role": "user", "content": "earlier"}],
    })
    assert res.status_code == 200
    assert res.content_type.startswith("application/x-ndjson")

    events = _ndjson_events(res)
    deltas = [e["d"] for e in events if e["t"] == "delta"]
    done = [e for e in events if e["t"] == "done"]
    assert "".join(deltas) == "Hello streamed world"
    assert len(done) == 1
    assert done[0]["message"] == "Hello streamed world"
    assert done[0]["session_id"] == "sess-1"
    assert done[0]["session"]["profiling_complete"] is True


def test_chat_stream_local_turn_single_chunk(client, monkeypatch):
    # profiling/reset turns go through _pre_llm_dispatch inside
    # process_message_stream — exercise the real one with LLM unavailable.
    import chat_engine
    monkeypatch.setattr(gc, "ask_groq_stream", lambda *a, **k: iter(()))
    # reset command is handled locally before any LLM call
    res = client.post("/api/chat/stream", json={
        "message": "reset",
        "session_data": {},
    })
    assert res.status_code == 200
    events = _ndjson_events(res)
    assert events[-1]["t"] == "done"
    assert "profile" in events[-1]["message"].lower()


def test_chat_stream_rejects_empty_message(client):
    res = client.post("/api/chat/stream", json={"message": "   "})
    assert res.status_code == 400


def test_chat_stream_rejects_oversized_message(client):
    res = client.post("/api/chat/stream", json={"message": "x" * 2001})
    assert res.status_code == 400


def test_chat_stream_error_event_on_exception(client, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("stream broke")
        yield  # pragma: no cover - makes this a generator

    monkeypatch.setattr(app_module, "process_message_stream", boom)
    res = client.post("/api/chat/stream", json={"message": "hi"})
    assert res.status_code == 200
    events = _ndjson_events(res)
    assert events[-1]["t"] == "error"
    assert "retry" in events[-1]["error"].lower()
