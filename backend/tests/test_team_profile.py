import time

import team_profile


def _seed_cache():
    team_profile._cache.update(at=time.time(), data={})


def test_is_team_query_matches_creator_questions():
    for q in [
        "who created you",
        "who are your developers",
        "who built this app",
        "tell me about kartik",
        "what did vijay do",
        "who is on the team",
        "who made aura ai",
    ]:
        assert team_profile.is_team_query(q), q


def test_is_team_query_ignores_normal_questions():
    for q in [
        "how do I become a data scientist",
        "suggest a resume summary",
        "interview questions for backend role",
        "",
        None,
    ]:
        assert not team_profile.is_team_query(q), q


def test_team_context_block_has_facts_and_links():
    _seed_cache()  # keep the test offline — no live GitHub fetch
    block = team_profile.team_context_block()
    for name in ("Kartik Pareek", "Vijay Dhakad", "Anubhav Joshi"):
        assert name in block
    assert "Poornima University" in block
    assert "github.com/kartik-pareek-ai" in block
    assert "linkedin.com/in/vijay-dhakad-56ba2b388" in block
    assert "never invent" in block.lower() or "Do NOT fabricate" in block


def test_fetch_github_profiles_graceful_on_failure(monkeypatch):
    import urllib.request

    def boom(req, timeout=None):
        raise OSError("no network")

    monkeypatch.setattr(urllib.request, "urlopen", boom)
    _seed_cache()
    assert team_profile.fetch_github_profiles() == {}
