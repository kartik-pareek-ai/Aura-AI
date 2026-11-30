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

    # Never emit more phases than requested weeks; merge surplus semesters
    # into the final phase so the plan always totals exactly total_weeks.
    n_phases = min(len(sem_keys), total_weeks)
    buckets = [[] for _ in range(n_phases)]
    for i, sem_key in enumerate(sem_keys):
        buckets[min(i * n_phases // len(sem_keys), n_phases - 1)].append(sem_key)

    base_weeks = total_weeks // n_phases
    extra_weeks = total_weeks % n_phases
    phases = []
    week_counter = 1

    for i, bucket in enumerate(buckets):
        merged_topics = []
        titles = []
        for sem_key in bucket:
            sem = roadmap[sem_key]
            titles.append(sem.get("title", ""))
            for t in sem.get("topics", []) or ["Core concepts"]:
                if t not in merged_topics:
                    merged_topics.append(t)
        topics = merged_topics or ["Core concepts"]

        n_weeks = base_weeks + (1 if i < extra_weeks else 0)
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
            "title": titles[0] if len(titles) == 1 else f"{titles[0]} +{len(titles) - 1} more",
            "summary": f"{career.get('title', career_role)} — {' / '.join(t for t in titles if t)}".strip(" —"),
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
