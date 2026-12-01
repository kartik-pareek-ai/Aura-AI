import pytest

import groq_client
import interview_engine
import resume_analyzer
import telemetry
from roadmap_engine import structured_planner


# ---------------------------------------------------------------------------
# JD analysis route
# ---------------------------------------------------------------------------

def test_jd_analyze_rejects_short_jd(client):
    res = client.post("/api/jd/analyze", json={"jd_text": "too short"})
    assert res.status_code == 400


def test_jd_analyze_rejects_non_string_fields(client):
    res = client.post(
        "/api/jd/analyze",
        json={"jd_text": "x" * 200, "resume_text": 123},
    )
    assert res.status_code == 400


def test_jd_analyze_returns_503_when_llm_unavailable(client, monkeypatch):
    monkeypatch.setattr(groq_client, "analyze_jd_alignment", lambda *a, **k: None)
    res = client.post(
        "/api/jd/analyze",
        json={"jd_text": "We are hiring a backend engineer. " * 10},
    )
    assert res.status_code == 503


def test_jd_analyze_returns_structured_result(client, monkeypatch):
    payload = {
        "matched_skills": ["Python"],
        "missing_jd_requirements": ["Kubernetes"],
        "role_fit_summary": "Good fit overall.",
        "interview_focus_topics": ["containers"],
        "priority_actions": ["deploy a k8s app"],
    }
    monkeypatch.setattr(groq_client, "analyze_jd_alignment", lambda *a, **k: payload)
    res = client.post(
        "/api/jd/analyze",
        json={"jd_text": "We are hiring a backend engineer. " * 10, "target_role": "SWE"},
    )
    assert res.status_code == 200
    body = res.get_json()
    assert body["matched_skills"] == ["Python"]
    assert body["missing_jd_requirements"] == ["Kubernetes"]


# ---------------------------------------------------------------------------
# Resume analysis route
# ---------------------------------------------------------------------------

def test_resume_analyze_rejects_short_text(client):
    res = client.post("/api/resume/analyze", json={"text": "short"})
    assert res.status_code == 422


def test_resume_analyze_structured_success(client, monkeypatch):
    structured = {
        "overall_score": 78,
        "category_scores": {"skills_match": 80, "project_impact": 70, "clarity_formatting": 85},
        "section_scores": {"format": 15, "keywords": 20, "experience": 22, "skills": 16, "education": 8},
        "strengths": ["clear structure"],
        "skill_gaps": ["testing"],
        "bullet_rewrites": [{"original": "did x", "improved": "did x, improving y by 30%"}],
        "missing_keywords": ["pytest"],
        "ats_compatibility": "High",
        "ats_reason": "Good keyword coverage.",
        "verdict": "Strong resume.",
        "analysis_summary": "Solid overall.",
    }
    monkeypatch.setattr(resume_analyzer, "analyze_resume_structured", lambda *a, **k: structured)
    res = client.post("/api/resume/analyze", json={"text": "Experienced software engineer resume. " * 10})
    assert res.status_code == 200
    body = res.get_json()
    assert body["overall_score"] == 78
    assert body["category_scores"]["skills_match"] == 80
    assert body["bullet_rewrites"]


# ---------------------------------------------------------------------------
# Adaptive interview flow
# ---------------------------------------------------------------------------

@pytest.fixture()
def interview_mocks(monkeypatch):
    monkeypatch.setattr(
        interview_engine,
        "generate_interview_question_json",
        lambda **k: {
            "question": "Describe a time you debugged a production issue.",
            "question_type": "behavioral",
            "focus_area": "debugging",
            "rationale": "probe fundamentals",
        },
    )
    monkeypatch.setattr(
        interview_engine,
        "evaluate_interview_answer_json",
        lambda **k: {
            "score": 7,
            "strengths": ["clear structure"],
            "missing": ["metrics"],
            "ideal_answer_outline": ["context", "action", "result"],
            "verdict": "Good answer.",
            "weakness_tags": ["quantification"],
        },
    )


def test_interview_start_and_answer_flow(client, interview_mocks):
    start = client.post(
        "/api/interview/start",
        json={"role": "Backend Engineer", "level": "Mid", "focus_area": "debugging"},
    )
    assert start.status_code == 200
    body = start.get_json()
    assert body["question"]
    assert body["interview_id"]

    # Short answer rejected
    short = client.post(
        "/api/interview/answer",
        json={"interview_id": body["interview_id"], "answer": "idk"},
    )
    assert short.status_code == 400

    # Valid answer evaluated with structured feedback
    good = client.post(
        "/api/interview/answer",
        json={
            "interview_id": body["interview_id"],
            "answer": "I reproduced the bug with logs, isolated the failing service, and rolled back the bad deploy.",
        },
    )
    assert good.status_code == 200
    out = good.get_json()
    assert out["score"] == 7
    assert out["structured_feedback"]["weakness_tags"] == ["quantification"]


def test_interview_answer_unknown_session_404(client):
    res = client.post(
        "/api/interview/answer",
        json={"interview_id": "does-not-exist", "answer": "a reasonably long answer here"},
    )
    assert res.status_code == 404


def test_interview_start_validates_empty_role(client):
    res = client.post("/api/interview/start", json={"role": "   "})
    assert res.status_code == 400


# ---------------------------------------------------------------------------
# Milestone roadmap fallback
# ---------------------------------------------------------------------------

def test_roadmap_plan_kb_fallback_when_llm_fails(client, monkeypatch):
    monkeypatch.setattr(groq_client, "generate_structured_roadmap", lambda *a, **k: None)
    res = client.post(
        "/api/roadmap/plan",
        json={"career_role": "data_scientist", "total_weeks": 8},
    )
    assert res.status_code == 200
    body = res.get_json()
    assert body["generated_by"] == "knowledge_base"
    assert body["total_weeks"] == 8
    assert body["phases"]


def test_roadmap_plan_unknown_role_404(client, monkeypatch):
    monkeypatch.setattr(groq_client, "generate_structured_roadmap", lambda *a, **k: None)
    res = client.post(
        "/api/roadmap/plan",
        json={"career_role": "underwater_basket_weaving", "total_weeks": 8},
    )
    assert res.status_code == 404


def test_roadmap_plan_rejects_empty_role(client):
    res = client.post("/api/roadmap/plan", json={"career_role": "  "})
    assert res.status_code == 400


# ---------------------------------------------------------------------------
# Telemetry & metrics
# ---------------------------------------------------------------------------

def test_request_id_header_returned(client):
    res = client.get("/api/status", headers={"X-Request-ID": "test-rid-123"})
    assert res.status_code == 200
    assert res.headers.get("X-Request-ID") == "test-rid-123"


def test_metrics_endpoint_reports_counters(client):
    client.get("/api/status")
    client.get("/api/health")
    res = client.get("/api/metrics")
    assert res.status_code == 200
    metrics = res.get_json()["metrics"]
    assert metrics["total_requests"] >= 2
    assert metrics["avg_latency_ms"] >= 0
    assert "GET /api/status" in metrics["requests_by_endpoint"]
    assert metrics["uptime_seconds"] >= 0


def test_metrics_buckets_bounded_for_unmatched_paths(client):
    client.get("/api/does-not-exist-1")
    client.get("/api/does-not-exist-2")
    metrics = client.get("/api/metrics").get_json()["metrics"]
    buckets = metrics["requests_by_endpoint"]
    # Raw request paths must never become bucket keys — unmatched traffic
    # collapses into a single bounded bucket ("unmatched" or the SPA
    # catch-all rule when a frontend build is present).
    assert not any("does-not-exist" in k for k in buckets)
    catch_all = [k for k in buckets if k in ("GET unmatched", "GET /<path:path>")]
    assert len(catch_all) == 1
    assert buckets[catch_all[0]]["requests"] >= 2


def test_metrics_bounds_arbitrary_method_tokens(client):
    client.open("/api/does-not-exist-y", method="PROBE999")
    buckets = client.get("/api/metrics").get_json()["metrics"]["requests_by_endpoint"]
    assert not any(k.startswith("PROBE999") for k in buckets)
    assert any(k.startswith("OTHER ") for k in buckets)


def test_metrics_counts_server_errors(client, monkeypatch):
    monkeypatch.setattr(
        structured_planner,
        "generate_milestone_plan",
        lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom")),
    )
    client.post("/api/roadmap/plan", json={"career_role": "data_scientist"})
    metrics = client.get("/api/metrics").get_json()["metrics"]
    assert metrics["error_count"] >= 1
    assert metrics["error_rate"] > 0
