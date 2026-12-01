from groq_client import (
    extract_json_block,
    sanitize_jd_analysis,
    sanitize_resume_analysis,
)


def test_extract_json_block_plain():
    assert extract_json_block('{"a": 1}') == {"a": 1}


def test_extract_json_block_fenced():
    assert extract_json_block('```json\n{"a": 2}\n```') == {"a": 2}


def test_extract_json_block_embedded():
    assert extract_json_block('Here is the result: {"a": 3} hope this helps') == {"a": 3}


def test_extract_json_block_invalid():
    assert extract_json_block("not json at all") is None
    assert extract_json_block("") is None
    assert extract_json_block(None) is None


def test_sanitize_resume_analysis_clamps_scores():
    raw = {
        "overall_score": 250,
        "category_scores": {"skills_match": -5, "project_impact": 55.6, "clarity_formatting": "bad"},
        "strengths": ["s1"],
        "skill_gaps": ["gap1"],
        "bullet_rewrites": [{"original": "did stuff", "improved": "improved stuff"}],
        "missing_keywords": ["k8s"],
        "ats_compatibility": "EXTREME",
        "verdict": "ok",
    }
    out = sanitize_resume_analysis(raw)
    assert out["overall_score"] == 100
    assert out["category_scores"]["skills_match"] == 0
    assert out["category_scores"]["project_impact"] == 56
    assert out["category_scores"]["clarity_formatting"] == 0
    assert out["ats_compatibility"] == "Medium"
    assert out["bullet_rewrites"] == [{"original": "did stuff", "improved": "improved stuff"}]


def test_sanitize_resume_analysis_nan_and_bad_types():
    out = sanitize_resume_analysis({"overall_score": float("nan"), "category_scores": "nope"})
    assert out["overall_score"] == 0
    assert out["category_scores"] == {"skills_match": 0, "project_impact": 0, "clarity_formatting": 0}


def test_sanitize_resume_analysis_rejects_non_dict():
    assert sanitize_resume_analysis([1, 2, 3]) is None
    assert sanitize_resume_analysis(None) is None


def test_sanitize_jd_analysis_valid():
    raw = {
        "matched_skills": ["Python"],
        "missing_jd_requirements": ["Kubernetes"],
        "role_fit_summary": "Decent fit.",
        "interview_focus_topics": ["system design"],
        "priority_actions": ["learn k8s"],
    }
    out = sanitize_jd_analysis(raw)
    assert out["matched_skills"] == ["Python"]
    assert out["role_fit_summary"] == "Decent fit."


def test_sanitize_jd_analysis_empty_returns_none():
    assert sanitize_jd_analysis({}) is None
    assert sanitize_jd_analysis({"matched_skills": []}) is None
    assert sanitize_jd_analysis("string") is None
