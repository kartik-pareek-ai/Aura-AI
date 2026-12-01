import time
import types

import pytest

import groq_client
import telemetry


def _fake_response(text):
    return types.SimpleNamespace(
        choices=[types.SimpleNamespace(message=types.SimpleNamespace(content=text))]
    )


class _FakeCompletions:
    def __init__(self, outcomes):
        self.outcomes = list(outcomes)
        self.calls = []

    def create(self, **kwargs):
        self.calls.append(kwargs.get("model"))
        outcome = self.outcomes.pop(0) if self.outcomes else _fake_response("ok")
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


class _FakeClient:
    def __init__(self, outcomes):
        self.chat = types.SimpleNamespace(completions=_FakeCompletions(outcomes))


@pytest.fixture(autouse=True)
def _fast_sleep(monkeypatch):
    monkeypatch.setattr(time, "sleep", lambda *_a, **_k: None)
    telemetry.reset_for_tests()
    yield


def test_task_model_chain_defaults():
    # No GROQ_MODELS override in test env -> per-task routing applies
    if groq_client._LEGACY_MODELS_SET:
        pytest.skip("GROQ_MODELS env override active")
    assert groq_client._model_chain_for_task("deep")[0] == groq_client.GROQ_MODEL_DEEP
    assert groq_client._model_chain_for_task("fast")[0] == groq_client.GROQ_MODEL_FAST
    assert groq_client.GROQ_MODEL_DEEP in groq_client._model_chain_for_task("fast")


def test_ask_groq_primary_success_no_fallback(monkeypatch):
    fake = _FakeClient([_fake_response("hello there")])
    monkeypatch.setattr(groq_client, "_get_groq_client", lambda: fake)
    telemetry.begin_model_call()

    result = groq_client.ask_groq("hi", task="deep")

    assert result == "hello there"
    info = telemetry.current_model_info()
    assert info == {"model": groq_client.GROQ_MODEL_DEEP, "fallback": False}


def test_ask_groq_falls_back_on_rate_limit(monkeypatch):
    if groq_client._LEGACY_MODELS_SET:
        pytest.skip("GROQ_MODELS env override active")
    rate_limit = Exception("Error code: 429 - rate_limit_exceeded")
    fake = _FakeClient([rate_limit, rate_limit, _fake_response("fallback reply")])
    monkeypatch.setattr(groq_client, "_get_groq_client", lambda: fake)
    telemetry.begin_model_call()

    result = groq_client.ask_groq("hi", task="deep")

    assert result == "fallback reply"
    models_used = fake.chat.completions.calls
    assert models_used[0] == groq_client.GROQ_MODEL_DEEP
    assert models_used[-1] == groq_client.GROQ_MODEL_FAST
    info = telemetry.current_model_info()
    assert info["model"] == groq_client.GROQ_MODEL_FAST
    assert info["fallback"] is True


def test_ask_groq_returns_none_when_all_models_fail(monkeypatch):
    fake = _FakeClient([Exception("boom")] * 10)
    monkeypatch.setattr(groq_client, "_get_groq_client", lambda: fake)
    telemetry.begin_model_call()

    assert groq_client.ask_groq("hi", task="deep") is None


def test_ask_groq_json_rejects_malformed(monkeypatch):
    fake = _FakeClient([_fake_response("this is not json")])
    monkeypatch.setattr(groq_client, "_get_groq_client", lambda: fake)
    telemetry.begin_model_call()

    assert groq_client.ask_groq_json("hi", "sys", task="fast") is None


def test_ask_groq_json_parses_valid(monkeypatch):
    fake = _FakeClient([_fake_response('{"score": 7, "ok": true}')])
    monkeypatch.setattr(groq_client, "_get_groq_client", lambda: fake)
    telemetry.begin_model_call()

    out = groq_client.ask_groq_json("hi", "sys", required_type=dict, task="fast")
    assert out == {"score": 7, "ok": True}
