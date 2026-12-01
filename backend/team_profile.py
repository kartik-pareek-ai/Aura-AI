"""Authoritative facts about the Aura AI team.

The chatbot must never invent credentials, degrees, employers, or years of
experience for the creators. Everything it may claim lives here; anything
beyond this is answered by pointing to the members' public profiles.
"""

import json
import logging
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

logger = logging.getLogger("aura.team_profile")

EDUCATION = (
    "All three members are B.Tech Computer Science & Engineering students "
    "(AI/ML specialization) at Poornima University, Jaipur. "
    "Aura AI was their first-year team project for CS50x."
)

TEAM = [
    {
        "name": "Kartik Pareek",
        "role": "Team Lead — full-stack architecture, Flask API backend, React frontend",
        "github": "kartik-pareek-ai",
        "linkedin": "https://www.linkedin.com/in/kartikpareekai",
    },
    {
        "name": "Vijay Dhakad",
        "role": "AI Engineer — Groq LLM orchestration, streaming chat, resume/interview engines, eval harness, backend",
        "github": "vijaydhakad9",
        "linkedin": "https://www.linkedin.com/in/vijay-dhakad-56ba2b388/",
    },
    {
        "name": "Anubhav Joshi",
        "role": "Frontend Engineer — React UI, design system, motion, responsive layouts",
        "github": "AnavJoshi",
        "linkedin": "https://www.linkedin.com/in/anubhav-joshi-357219424/",
    },
]

_TEAM_QUERY_RE = re.compile(
    r"(creator|creators|developer|developers|engineer|engineers|team\b|who\s+(built|made|created|developed)|"
    r"built by|made by|created by|developed by|your\s+(maker|author|owner|creator)|"
    r"kartik|pareek|vijay|dhakad|anubhav|joshi|anavjoshi|poornima)",
    re.IGNORECASE,
)

_GITHUB_FIELDS = ("login", "name", "bio", "company", "location", "blog",
                  "public_repos", "followers", "following", "created_at")

# {"at": epoch, "data": {name: profile}} — failures are cached briefly too so a
# GitHub outage doesn't add latency to every team question.
_cache = {"at": 0.0, "data": {}}
_CACHE_TTL = 3600.0
_FAIL_TTL = 300.0


def is_team_query(text: str) -> bool:
    return bool(_TEAM_QUERY_RE.search(text or ""))


def _fetch_one(login: str, timeout: float) -> dict:
    req = urllib.request.Request(
        f"https://api.github.com/users/{login}",
        headers={"User-Agent": "aura-ai", "Accept": "application/vnd.github+json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return {k: data[k] for k in _GITHUB_FIELDS if data.get(k)}


def fetch_github_profiles(timeout: float = 2.5) -> dict:
    """Fetch public GitHub profile fields for each member in parallel.
    Returns {} on failure; fresh results are cached for an hour, failures
    for five minutes, and stale data keeps being served through outages."""
    now = time.time()
    age = now - _cache["at"]
    ttl = _CACHE_TTL if _cache["data"] else _FAIL_TTL
    if age < ttl:
        return _cache["data"]
    out = {}
    def _safe(login):
        try:
            return _fetch_one(login, timeout)
        except Exception as e:
            logger.debug(f"GitHub profile fetch failed for {login}: {e}")
            return {}
    try:
        with ThreadPoolExecutor(max_workers=len(TEAM)) as pool:
            results = list(pool.map(lambda m: _safe(m["github"]), TEAM))
        for member, profile in zip(TEAM, results):
            if profile:
                out[member["name"]] = profile
    except Exception as e:
        logger.debug(f"GitHub profile fetch failed: {e}")
    if out:
        _cache["at"], _cache["data"] = now, out
    elif not _cache["data"]:
        _cache["at"] = now  # cache the failure briefly
    else:
        # keep serving stale data but retry again after the failure TTL
        _cache["at"] = now - _CACHE_TTL + _FAIL_TTL
    return _cache["data"]


def team_context_block() -> str:
    """System-prompt section injected only for team/creator questions."""
    lines = [
        "## TEAM FACTS (AUTHORITATIVE — never invent details beyond these)",
        EDUCATION,
        "Aura AI was built with equal contribution by three members:",
    ]
    for m in TEAM:
        lines.append(f"- {m['name']} — {m['role']}. GitHub: github.com/{m['github']} · LinkedIn: {m['linkedin']}")

    github = fetch_github_profiles()
    if github:
        lines.append("Live public GitHub profile snapshot (prefer over guessing; may lag reality slightly):")
        for name, profile in github.items():
            bits = [f"{k}: {v}" for k, v in profile.items() if k not in ("login", "created_at")]
            if bits:
                lines.append(f"- {name} — " + "; ".join(bits))

    lines.append(
        "Rules: credit all three equally as full contributors — never rank, diminish, or omit anyone. "
        "Do NOT fabricate degrees, years of experience, employers, achievements, or personal details. "
        "For background details not listed here, share the GitHub/LinkedIn links above and say the profiles carry the latest information."
    )
    return "\n".join(lines)
