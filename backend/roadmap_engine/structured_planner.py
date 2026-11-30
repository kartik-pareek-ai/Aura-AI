import logging
from .roadmap_generator import KB

logger = logging.getLogger("aura.roadmap_planner")


def _kb_fallback_plan(career_role: str, total_weeks: int, focus_area: str = "") -> dict | None:
    """Derive a phase/week plan from the curated knowledge base when the LLM is unavailable."""
    career = KB.get("careers", {}).get(career_role)
    if not career:
        return None

    roadmap = career.get("roadmap", {})
    projects = career.get("projects", []) or ["Capstone project"]
    sem_keys = sorted(roadmap.keys(), key=lambda k: int(k.split("_")[1]))
    if not sem_keys:
        return None

    weeks_per_phase = max(1, total_weeks // len(sem_keys))
    extra = total_weeks % len(sem_keys)
    phases = []
    week_counter = 1

    for i, sem_key in enumerate(sem_keys):
        sem = roadmap[sem_key]
        topics = sem.get("topics", []) or ["Core concepts"]
        n_weeks = weeks_per_phase + (1 if i < extra else 0)
        weeks = []
        for w in range(n_weeks):
            topic = topics[w % len(topics)]
            rotated = topics[w % len(topics):] + topics[:w % len(topics)]
            weeks.append({
                "week": week_counter,
                "focus": topic,
                "topics": rotated[:4] or [topic],
                "build_task": projects[(week_counter - 1) % len(projects)] if projects else "Weekly practice exercise",
                "checkpoint": f"Complete {topic} exercises and explain the concept in your own words",
            })
            week_counter += 1

        phases.append({
            "title": sem.get("title", f"Phase {i + 1}"),
            "summary": f"{career.get('title', career_role)} — {sem.get('title', '')}".strip(" —"),
            "weeks": weeks,
        })

    return {
        "career_role": career.get("title", career_role),
        "total_weeks": sum(len(p["weeks"]) for p in phases),
        "phases": phases,
        "generated_by": "knowledge_base",
    }


def generate_milestone_plan(career_role: str, total_weeks: int = 12, focus_area: str = "") -> dict:
    """
    Generate a milestone-driven phase/week roadmap.
    Tries the LLM first; falls back to the curated knowledge base.
    """
    total_weeks = max(4, min(int(total_weeks or 12), 52))
    focus_area = str(focus_area or "")[:160]

    try:
        from groq_client import generate_structured_roadmap
        career = KB.get("careers", {}).get(career_role, {})
        display_role = career.get("title", career_role)
        plan = generate_structured_roadmap(
            career_role=display_role,
            total_weeks=total_weeks,
            focus_area=focus_area,
        )
        if plan:
            plan["generated_by"] = "llm"
            return plan
    except Exception as e:
        logger.warning(f"LLM roadmap generation failed, using KB fallback: {e}")

    fallback = _kb_fallback_plan(career_role, total_weeks, focus_area)
    if fallback:
        return fallback

    return {"error": f"No roadmap data available for role '{career_role}'."}
