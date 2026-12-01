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

# Strong signals (member names, "creator", Poornima) always indicate a team
# question. Generic role words (engineer, developer, team, who built…) only
# count when the message also references Aura/this app — otherwise ordinary
# career questions like "how do I become a software engineer" would match.
_STRONG_RE = re.compile(
    r"(creator|creators|kartik|pareek|vijay|dhakad|anubhav|joshi|anavjoshi|poornima|"
    r"on\s+the\s+team|your\s+team|who\s+\S*\s*team)",
    re.IGNORECASE,
)
_WEAK_RE = re.compile(
    r"(developer|engineer|team\b|who\s+(built|made|created|developed)|"
    r"built\s+by|made\s+by|created\s+by|developed\s+by|your\s+(maker|author|owner|creator))",
    re.IGNORECASE,
)
_AURA_RE = re.compile(r"\b(aura|app|this|website|project|platform|you|your)\b", re.IGNORECASE)

_GITHUB_FIELDS = ("login", "name", "bio", "company", "location", "blog",
                  "public_repos", "followers", "following", "created_at")

# {"at": epoch, "data": {name: profile}} — failures are cached briefly too so a
# GitHub outage doesn't add latency to every team question.
_cache = {"at": 0.0, "data": {}}
_CACHE_TTL = 3600.0
_FAIL_TTL = 300.0


def is_team_query(text: str) -> bool:
    t = text or ""
    if _STRONG_RE.search(t):
        return True
    return bool(_WEAK_RE.search(t) and _AURA_RE.search(t))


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
    # Merge fresh profiles over the cached snapshot so a single failed member
    # keeps their stale entry instead of being dropped for an hour.
    merged = {**_cache["data"], **out}
    if len(out) == len(TEAM):
        _cache["at"], _cache["data"] = now, merged
    elif merged:
        # partial or failed refresh — serve merged data, retry after failure TTL
        _cache["at"] = now - _CACHE_TTL + _FAIL_TTL
        _cache["data"] = merged
    elif not out:
        _cache["at"] = now  # cache the failure briefly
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
