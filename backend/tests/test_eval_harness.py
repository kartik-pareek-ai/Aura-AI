"""Golden-dataset LLM evaluation harness.

Offline, deterministic "model" fixtures verify the structured-output
contracts end to end: schema validity, score bounds, monotonicity
(stronger inputs must score higher than weak ones), and fallback
behavior when the model is unavailable or returns malformed output.

Run with:  python -m pytest tests/test_eval_harness.py -v
"""

import pytest

import groq_client as gc
import resume_analyzer
import interview_engine
from roadmap_engine.structured_planner import generate_milestone_plan


# ---------------------------------------------------------------------------
# Golden fixtures
# ---------------------------------------------------------------------------

STRONG_RESUME = """
ALEX CHEN — Senior ML Engineer
alex.chen@example.com | San Francisco, CA

SUMMARY
ML engineer with 6 years building production ranking and forecasting systems.

EXPERIENCE
Senior ML Engineer, Nova Labs (2021 - Present)
- Led a team of 4 engineers to design and ship a Kubernetes-based feature
  store serving 40M daily predictions at 40ms p99 latency.
- Architected a PyTorch ranking pipeline that improved click-through rate
  by 18%; owned model training, evaluation, and deployment end to end.
- Mentored 3 junior engineers; introduced pytest coverage that cut
  regression escapes by half.
- Scaled SQL feature pipelines on Spark, reducing nightly batch time
  from 6h to 45m.

Machine Learning Engineer, Bright Metrics (2018 - 2021)
- Built and deployed computer-vision models with Docker on AWS;
  improved defect detection precision by 12 points.
- Designed A/B experimentation framework used by 6 product teams.

SKILLS
Python, PyTorch, Kubernetes, Docker, SQL, Spark, AWS, pytest, React

EDUCATION
M.S. Computer Science, State University (2018)
"""

WEAK_RESUME = """
SAM LEE
sam.lee@example.com

SUMMARY
Student looking for a job. Interested in computers and technology.
Familiar with some programming.

EDUCATION
B.Tech Computer Science, City College (2024)

SKILLS
Microsoft Word, basic computer skills
"""

TARGET_JD = """
We are hiring a Machine Learning Engineer.

Requirements:
- 4+ years building production ML systems in Python
- Experience with Kubernetes and Docker for model deployment
- Strong SQL and data pipeline skills (Spark preferred)
- Experience with PyTorch or TensorFlow
- AWS cloud experience
- React or frontend exposure is a plus

Nice to have: mentoring experience, A/B testing.
"""

STRONG_ANSWER = """
In my last role I owned the latency budget for our ranking service. When
p99 latency regressed to 900ms, I led a 3-person task force: first I
profiled the pipeline with PySpark and found the feature join was the
bottleneck, then I redesigned it as a pre-aggregated SQL feature store
deployed on Kubernetes. We rolled it out behind a flag, ran a two-week
A/B test, and shipped to 100% after error rates stayed flat. Result: p99
dropped to 210ms and the model's click-through improved 6%. I documented
the runbook and mentored two engineers on the new architecture.
"""

WEAK_ANSWER = """
I worked on some projects in college. I used Python a bit and made a small
website. I think I can learn whatever is needed. My team helped and we
finished on time. It was a good experience overall.
"""

ROADMAP_ROLE = "ml_engineer"

JD_REQUIREMENTS = ["Python", "Kubernetes", "Docker", "SQL", "PyTorch", "AWS", "React"]


# ---------------------------------------------------------------------------
# Deterministic fake model — scores fixture content, returns schema-shaped JSON
# ---------------------------------------------------------------------------

_QUALITY_SIGNALS = [
    "python", "pytorch", "kubernetes", "docker", "sql", "spark", "aws",
    "led", "architected", "owned", "designed", "deployed", "mentored",
    "improved", "scaled", "production",
]


def _quality_score(text: str) -> int:
    hits = sum(1 for s in _QUALITY_SIGNALS if s in text.lower())
    return min(96, 30 + hits * 9)


def _fake_resume_eval(user_message: str) -> dict:
    score = _quality_score(user_message)
    strong = score >= 70
    return {
        "overall_score": score,
        "category_scores": {
            "skills_match": min(100, score + 4),
            "project_impact": score - 6 if strong else score - 20,
            "clarity_formatting": 80 if strong else 45,
        },
        "section_scores": {"format": 15, "keywords": 20, "experience": 20, "skills": 15, "education": 8},
        "strengths": ["Clear technical depth", "Quantified impact"] if strong else ["Enrolled in CS program"],
        "skill_gaps": [] if strong else ["Production ML experience", "Kubernetes", "SQL pipelines"],
        "bullet_rewrites": [
            {"original": "worked on models", "improved": "Shipped a PyTorch ranking model improving CTR 18%"}
        ],
        "missing_keywords": [] if strong else ["PyTorch", "Kubernetes", "Docker"],
        "ats_compatibility": "High" if strong else "Low",
        "ats_reason": "Strong keyword coverage." if strong else "Missing core ML keywords.",
        "verdict": "Strong candidate." if strong else "Entry-level profile.",
        "analysis_summary": f"Model-scored resume at {score}/100.",
    }


def _fake_jd_eval(user_message: str) -> dict:
    # Score only the candidate resume section — the JD text itself lists
    # every requirement and would trivially "match" all of them.
    if "CANDIDATE RESUME:" in user_message:
        resume_part = user_message.split("CANDIDATE RESUME:", 1)[1].lower()
    else:
        resume_part = ""
    matched = [r for r in JD_REQUIREMENTS if r.lower() in resume_part]
    missing = [r for r in JD_REQUIREMENTS if r.lower() not in resume_part]
    return {
        "matched_skills": matched,
        "missing_jd_requirements": missing,
        "role_fit_summary": (
            f"Candidate covers {len(matched)}/{len(JD_REQUIREMENTS)} listed requirements."
        ),
        "interview_focus_topics": [f"Deep-dive on {m}" for m in missing[:4]],
        "priority_actions": [f"Close the {m} gap" for m in missing[:3]],
    }


def _fake_interview_eval(user_message: str) -> dict:
    answer = user_message.split("Candidate Answer:", 1)[-1]
    score = max(1, min(10, _quality_score(answer) // 10))
    strong = score >= 7
    return {
        "score": score,
        "strengths": ["Structured STAR narrative", "Quantified result"] if strong else ["Showed enthusiasm"],
        "missing": [] if strong else ["Specific technical detail", "Measurable outcome"],
        "ideal_answer_outline": ["Context", "Action", "Result"],
        "verdict": "Strong answer." if strong else "Answer lacked specifics.",
        "weakness_tags": [] if strong else ["vague", "no_metrics"],
    }


def _fake_question(user_message: str) -> dict:
    return {
        "question": "Walk me through a production ML system you owned end to end.",
        "question_type": "technical",
        "focus_area": "system design",
        "rationale": "probe depth",
    }


def _fake_roadmap(user_message: str) -> dict:
    import re
    m = re.search(r"Total weeks available:\s*(\d+)", user_message)
    total = int(m.group(1)) if m else 12
    # Two phases splitting weeks evenly; generate_structured_roadmap
    # requires the emitted week count to equal total_weeks exactly.
    w1 = total // 2
    w2 = total - w1

    def _weeks(start, count, focus):
        return [
            {
                "week": start + i,
                "focus": focus,
                "topics": [focus, "practice"],
                "build_task": f"Build {focus} exercise {i + 1}",
                "checkpoint": f"Demo {focus} checkpoint {i + 1}",
            }
            for i in range(count)
        ]

    return {
        "career_role": "Machine Learning Engineer",
        "phases": [
            {"title": "Foundations", "summary": "Core ML skills", "weeks": _weeks(1, w1, "Python & PyTorch")},
            {"title": "Production", "summary": "Deploy at scale", "weeks": _weeks(w1 + 1, w2, "Kubernetes & MLOps")},
        ],
    }


def _fake_ask_groq_json(user_message, system_prompt, **kwargs):
    if system_prompt is gc.RESUME_JSON_SYSTEM_PROMPT:
        return _fake_resume_eval(user_message)
    if system_prompt is gc.JD_ANALYSIS_SYSTEM_PROMPT:
        return _fake_jd_eval(user_message)
    if system_prompt is gc.INTERVIEW_JSON_SYSTEM_PROMPT:
        if "Evaluate this answer" in user_message:
            return _fake_interview_eval(user_message)
        return _fake_question(user_message)
    if system_prompt is gc.ROADMAP_JSON_SYSTEM_PROMPT:
        return _fake_roadmap(user_message)
    return None


@pytest.fixture()
def eval_model(monkeypatch):
    monkeypatch.setattr(gc, "ask_groq_json", _fake_ask_groq_json)
    return _fake_ask_groq_json


# ---------------------------------------------------------------------------
# Schema validity
# ---------------------------------------------------------------------------

REQUIRED_RESUME_KEYS = {
    "overall_score", "category_scores", "section_scores", "strengths",
    "skill_gaps", "bullet_rewrites", "missing_keywords",
    "ats_compatibility", "ats_reason", "verdict", "analysis_summary",
}
REQUIRED_JD_KEYS = {
    "matched_skills", "missing_jd_requirements", "role_fit_summary",
    "interview_focus_topics", "priority_actions",
}


def _assert_resume_schema(result: dict):
    missing = REQUIRED_RESUME_KEYS - set(result)
    assert not missing, f"resume result missing keys: {missing}"
    assert isinstance(result["overall_score"], int)
    assert 0 <= result["overall_score"] <= 100
    for key in ("skills_match", "project_impact", "clarity_formatting"):
        assert 0 <= result["category_scores"][key] <= 100
    assert result["ats_compatibility"] in ("High", "Medium", "Low")
    for rw in result["bullet_rewrites"]:
        assert set(rw) == {"original", "improved"}


def test_eval_resume_schema_valid_for_golden_inputs(eval_model):
    for text in (STRONG_RESUME, WEAK_RESUME):
        result = gc.analyze_resume_structured(text)
        assert result is not None
        _assert_resume_schema(result)


def test_eval_jd_schema_valid(eval_model):
    result = gc.analyze_jd_alignment(TARGET_JD, resume_text=STRONG_RESUME, target_role="ML Engineer")
    assert result is not None
    assert not (REQUIRED_JD_KEYS - set(result))
    for key in REQUIRED_JD_KEYS - {"role_fit_summary"}:
        assert isinstance(result[key], list)
    assert isinstance(result["role_fit_summary"], str) and result["role_fit_summary"]


def test_eval_interview_eval_schema_valid(eval_model):
    session = interview_engine.start_interview_session("ml_engineer", "experienced", "system design")
    q = interview_engine.get_next_question(session)
    session["current_question"] = q["question"]
    result = interview_engine.evaluate_answer(session, STRONG_ANSWER)
    fb = result["structured_feedback"]
    assert isinstance(fb["score"], int) and 1 <= fb["score"] <= 10
    for key in ("strengths", "missing", "ideal_answer_outline", "weakness_tags"):
        assert isinstance(fb[key], list)
    assert result["completed"] is False


# ---------------------------------------------------------------------------
# Monotonicity — stronger inputs must score better
# ---------------------------------------------------------------------------

def test_eval_resume_scores_are_monotonic(eval_model):
    strong = gc.analyze_resume_structured(STRONG_RESUME)
    weak = gc.analyze_resume_structured(WEAK_RESUME)
    assert strong["overall_score"] > weak["overall_score"]
    assert strong["ats_compatibility"] == "High"
    assert weak["ats_compatibility"] == "Low"
    assert len(weak["missing_keywords"]) > len(strong["missing_keywords"])


def test_eval_resume_end_to_end_returns_structured_result(eval_model):
    result = resume_analyzer.analyze_resume(resume_text=STRONG_RESUME)
    # analyze_resume maps the sanitized schema onto the API contract
    assert result["overall_score"] == result["score"]
    assert 0 <= result["overall_score"] <= 100
    assert set(result["category_scores"]) == {"skills_match", "project_impact", "clarity_formatting"}
    assert result["ats_level"] in ("High", "Medium", "Low")
    assert result["bullet_rewrites"]
    assert result["word_count"] > 0


def test_eval_jd_alignment_improves_with_stronger_resume(eval_model):
    strong = gc.analyze_jd_alignment(TARGET_JD, resume_text=STRONG_RESUME, target_role="ML Engineer")
    weak = gc.analyze_jd_alignment(TARGET_JD, resume_text=WEAK_RESUME, target_role="ML Engineer")
    assert len(strong["matched_skills"]) > len(weak["matched_skills"])
    assert len(strong["missing_jd_requirements"]) < len(weak["missing_jd_requirements"])
    assert set(strong["matched_skills"]) <= set(JD_REQUIREMENTS)


def test_eval_interview_answer_scores_are_monotonic(eval_model):
    def _score(answer):
        session = interview_engine.start_interview_session("ml_engineer", "experienced")
        q = interview_engine.get_next_question(session)
        session["current_question"] = q["question"]
        return interview_engine.evaluate_answer(session, answer)

    strong = _score(STRONG_ANSWER)
    weak = _score(WEAK_ANSWER)
    assert strong["score"] > weak["score"]
    assert strong["structured_feedback"]["score"] == strong["score"]
    assert len(weak["structured_feedback"]["missing"]) > 0


# ---------------------------------------------------------------------------
# Roadmap generation — LLM path and KB fallback
# ---------------------------------------------------------------------------

def test_eval_roadmap_llm_path_normalizes_weeks(eval_model):
    plan = generate_milestone_plan(ROADMAP_ROLE, total_weeks=12)
    assert plan.get("generated_by") == "llm"
    assert plan["total_weeks"] == 12
    weeks = [w for p in plan["phases"] for w in p["weeks"]]
    assert len(weeks) == 12
    assert [w["week"] for w in weeks] == list(range(1, 13))
    for w in weeks:
        assert w["focus"] and w["build_task"] and w["checkpoint"]


def test_eval_roadmap_falls_back_to_kb_when_llm_fails(monkeypatch):
    monkeypatch.setattr(gc, "ask_groq_json", lambda *a, **k: None)
    plan = generate_milestone_plan(ROADMAP_ROLE, total_weeks=8)
    assert plan.get("generated_by") == "knowledge_base"
    assert plan["total_weeks"] == 8


def test_eval_roadmap_rejects_week_mismatch(monkeypatch):
    def _bad_roadmap(user_message, system_prompt, **kwargs):
        if system_prompt is gc.ROADMAP_JSON_SYSTEM_PROMPT:
            return {"phases": [{"title": "Only", "weeks": [
                {"week": 1, "focus": "x", "topics": [], "build_task": "t", "checkpoint": "c"}
            ]}]}
        return _fake_ask_groq_json(user_message, system_prompt, **kwargs)

    monkeypatch.setattr(gc, "ask_groq_json", _bad_roadmap)
    plan = generate_milestone_plan(ROADMAP_ROLE, total_weeks=12)
    # 1 emitted week != 12 requested -> LLM plan rejected -> KB fallback
    assert plan.get("generated_by") == "knowledge_base"
    assert plan["total_weeks"] == 12


# ---------------------------------------------------------------------------
# Fallback behavior when the model is unavailable or malformed
# ---------------------------------------------------------------------------

def test_eval_resume_falls_back_to_legacy_text(monkeypatch):
    monkeypatch.setattr(gc, "ask_groq_json", lambda *a, **k: None)
    monkeypatch.setattr(
        resume_analyzer, "analyze_resume_with_groq",
        lambda *a, **k: "OVERALL SCORE: 74\nATS COMPATIBILITY: High\nFormat: 15/20",
    )
    result = resume_analyzer.analyze_resume(resume_text=STRONG_RESUME)
    assert result["score"] == 74
    assert result["ats_level"] == "High"
    assert "analysis" in result


def test_eval_interview_eval_falls_back_to_legacy(monkeypatch):
    monkeypatch.setattr(gc, "ask_groq_json", lambda *a, **k: None)
    monkeypatch.setattr(
        interview_engine, "evaluate_interview_answer",
        lambda **k: "Feedback text. Score: 8/10",
    )
    # keep the test offline: without this, get_next_question's legacy
    # branch would call the real Groq client when credentials exist
    monkeypatch.setattr(
        interview_engine, "generate_interview_question",
        lambda **k: "Describe a challenging problem you solved.",
    )
    session = interview_engine.start_interview_session("ml_engineer", "experienced")
    q = interview_engine.get_next_question(session)
    session["current_question"] = q["question"]
    result = interview_engine.evaluate_answer(session, STRONG_ANSWER)
    assert result["score"] == 8
    assert result["structured_feedback"]["score"] == 8


def test_eval_jd_alignment_returns_none_when_llm_fails(monkeypatch):
    monkeypatch.setattr(gc, "ask_groq_json", lambda *a, **k: None)
    assert gc.analyze_jd_alignment(TARGET_JD, resume_text=STRONG_RESUME) is None


def test_eval_malformed_model_output_rejected(monkeypatch):
    """ask_groq_json must reject non-JSON / wrong-type payloads."""
    monkeypatch.setattr(gc, "ask_groq", lambda *a, **k: "not json at all")
    assert gc.ask_groq_json("hi", "sys") is None
    monkeypatch.setattr(gc, "ask_groq", lambda *a, **k: '{"a": 1}')
    assert gc.ask_groq_json("hi", "sys") == {"a": 1}
