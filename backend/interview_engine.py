import re
from groq_client import (
    generate_interview_question,
    evaluate_interview_answer,
    generate_interview_question_json,
    evaluate_interview_answer_json,
)

MIN_ANSWER_CHARS = 20


def start_interview_session(role: str, level: str, focus_area: str = "") -> dict:
    return {
        "role": role,
        "level": level,
        "focus_area": str(focus_area or "")[:160],
        "question_num": 1,
        "total_questions": 6,
        "asked_questions": [],
        "answer_history": [],
        "scores": [],
        "feedbacks": [],
        "current_question": None,
        "current_question_meta": {},
        "completed": False
    }


def _legacy_question(question_num: int, session: dict) -> dict:
    question = generate_interview_question(
        role=session["role"],
        level=session["level"],
        question_num=session["question_num"],
        asked_questions=session["asked_questions"]
    )
    if not question:
        question = f"Q{session['question_num']}. Describe a challenging problem you solved and the approach you took."
    return {"question": question}


def get_next_question(session: dict) -> dict:
    if session["question_num"] > session["total_questions"]:
        session["completed"] = True
        return {"completed": True, "summary": _generate_summary(session)}

    structured = generate_interview_question_json(
        role=session["role"],
        level=session["level"],
        question_num=session["question_num"],
        asked_questions=session["asked_questions"],
        answer_history=session.get("answer_history", []),
        focus_area=session.get("focus_area", "")
    )

    if structured and structured.get("question"):
        question = str(structured["question"])[:600]
        meta = {
            "question_type": str(structured.get("question_type", ""))[:40],
            "focus_area": str(structured.get("focus_area", ""))[:120],
            "rationale": str(structured.get("rationale", ""))[:200],
        }
    else:
        legacy = _legacy_question(session["question_num"], session)
        question = legacy["question"]
        meta = {}

    session["current_question"] = question
    session["current_question_meta"] = meta
    session["asked_questions"].append(question)

    return {
        "completed": False,
        "question": question,
        "question_num": session["question_num"],
        "total_questions": session["total_questions"],
        "question_type": meta.get("question_type", ""),
        "focus_area": meta.get("focus_area", "")
    }


def _format_structured_feedback(ev: dict) -> str:
    parts = []
    strengths = ev.get("strengths") or []
    missing = ev.get("missing") or []
    outline = ev.get("ideal_answer_outline") or []
    if strengths:
        parts.append("**Strengths:**\n" + "\n".join(f"• {s}" for s in strengths[:4]))
    if missing:
        parts.append("**What was missing:**\n" + "\n".join(f"• {m}" for m in missing[:4]))
    if outline:
        parts.append("**Ideal answer outline:**\n" + "\n".join(f"{i+1}. {o}" for i, o in enumerate(outline[:5])))
    if ev.get("verdict"):
        parts.append(f"**Verdict:** {ev['verdict']}")
    return "\n\n".join(parts) or "Answer submitted. Focus on structuring responses using STAR (Situation, Task, Action, Result)."


def evaluate_answer(session: dict, user_answer: str) -> dict:
    answer = (user_answer or "").strip()
    if not answer:
        return {
            "error": "Please provide an answer to continue.",
            "question": session.get("current_question", "")
        }
    if len(answer) < MIN_ANSWER_CHARS:
        return {
            "error": f"Answer too short ({len(answer)} chars). Please give a more detailed response (aim for 2-4 sentences).",
            "question": session.get("current_question", "")
        }

    question = session.get("current_question", "")
    eval_result = evaluate_interview_answer_json(
        question=question,
        answer=answer[:1500],
        role=session["role"],
        level=session["level"],
        focus_area=session.get("focus_area", "")
    )

    def _valid_eval(ev):
        if not isinstance(ev, dict):
            return False
        try:
            score_value = float(ev.get("score"))
        except (TypeError, ValueError):
            return False
        if score_value != score_value or score_value in (float("inf"), float("-inf")):
            return False
        for key in ("strengths", "missing", "ideal_answer_outline", "weakness_tags"):
            if ev.get(key) is not None and not isinstance(ev.get(key), list):
                return False
        return True

    if _valid_eval(eval_result):
        score = max(1, min(10, int(float(eval_result.get("score", 6)))))
        feedback_text = _format_structured_feedback(eval_result)
        structured_feedback = {
            "score": score,
            "strengths": [str(s)[:200] for s in (eval_result.get("strengths") or [])[:5]],
            "missing": [str(m)[:200] for m in (eval_result.get("missing") or [])[:5]],
            "ideal_answer_outline": [str(o)[:250] for o in (eval_result.get("ideal_answer_outline") or [])[:6]],
            "verdict": str(eval_result.get("verdict", ""))[:300],
            "weakness_tags": [str(t)[:40] for t in (eval_result.get("weakness_tags") or [])[:6]],
        }
    else:
        # Legacy free-text fallback
        feedback = evaluate_interview_answer(
            question=question,
            answer=answer,
            role=session["role"],
            level=session["level"]
        )
        feedback_text = feedback or "Answer submitted. Focus on structuring responses using STAR (Situation, Task, Action, Result)."
        score_match = re.search(r'Score[:\s]+(\d+)/10', feedback_text, re.IGNORECASE)
        score = int(score_match.group(1)) if score_match else 6
        structured_feedback = {
            "score": score,
            "strengths": [],
            "missing": [],
            "ideal_answer_outline": [],
            "verdict": "",
            "weakness_tags": [],
        }

    session["answer_history"].append({
        "question": question,
        "feedback": structured_feedback,
    })
    session["scores"].append(score)
    session["feedbacks"].append({
        "question": question,
        "feedback": feedback_text,
        "score": score,
        "structured": structured_feedback,
    })
    session["question_num"] += 1

    if session["question_num"] > session["total_questions"]:
        session["completed"] = True
        return {
            "feedback": feedback_text,
            "structured_feedback": structured_feedback,
            "score": score,
            "completed": True,
            "summary": _generate_summary(session)
        }

    return {
        "feedback": feedback_text,
        "structured_feedback": structured_feedback,
        "score": score,
        "completed": False,
        "next_question_ready": True
    }


def _generate_summary(session: dict) -> dict:
    scores = session["scores"]
    if not scores:
        return {"overall_score": 0, "grade": "N/A", "message": "No answers recorded."}

    avg = sum(scores) / len(scores)
    overall = round(avg * 10)

    if overall >= 80:
        grade = "Excellent"
        message = "Outstanding preparation and clear articulation."
        color = "green"
    elif overall >= 65:
        grade = "Good"
        message = "Solid foundation with room for more quantified examples."
        color = "blue"
    elif overall >= 50:
        grade = "Average"
        message = "Fair attempt. Focus on technical specifics and structured delivery."
        color = "yellow"
    else:
        grade = "Needs Practice"
        message = "Consistent practice with domain questions will build strong confidence."
        color = "red"

    weakest_idx = scores.index(min(scores)) if scores else 0
    strongest_idx = scores.index(max(scores)) if scores else 0

    # Aggregate recurring weakness tags across answers for targeted advice
    tag_counts = {}
    for fb in session["feedbacks"]:
        for tag in (fb.get("structured") or {}).get("weakness_tags", []):
            tag_counts[tag] = tag_counts.get(tag, 0) + 1
    focus_areas = [t for t, _ in sorted(tag_counts.items(), key=lambda kv: -kv[1])[:4]]

    return {
        "overall_score": overall,
        "average_score": round(avg, 1),
        "grade": grade,
        "grade_color": color,
        "message": message,
        "total_questions": len(scores),
        "scores": scores,
        "weakest_question": session["feedbacks"][weakest_idx]["question"] if session["feedbacks"] else "",
        "strongest_question": session["feedbacks"][strongest_idx]["question"] if session["feedbacks"] else "",
        "focus_areas_to_improve": focus_areas,
        "per_question": [
            {
                "question": fb["question"],
                "score": fb["score"],
                "strengths": (fb.get("structured") or {}).get("strengths", [])[:3],
                "missing": (fb.get("structured") or {}).get("missing", [])[:3],
            }
            for fb in session["feedbacks"]
        ]
    }
