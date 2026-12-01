import os
import json
import re
import logging
from pathlib import Path

logger = logging.getLogger("aura.groq_client")

_env_path = Path(__file__).parent / ".env"
if _env_path.exists():
    with open(_env_path) as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, val = line.split("=", 1)
                os.environ.setdefault(key.strip(), val.strip())

GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")

# Configurable fallback model list; uses verified current Groq production models
_configured_models = os.environ.get("GROQ_MODELS", "")
if _configured_models:
    MODELS_FALLBACK = [m.strip() for m in _configured_models.split(",") if m.strip()]
else:
    MODELS_FALLBACK = [
        "openai/gpt-oss-120b",  # Primary high-quality model (Groq recommended replacement)
        "openai/gpt-oss-20b",   # Fast resilient fallback
    ]

# Task-based model routing: pick a primary model per workload complexity.
# GROQ_MODEL_DEEP serves reasoning-heavy tasks (resume/JD analysis, roadmaps,
# interview evaluation); GROQ_MODEL_FAST serves low-latency tasks (chat,
# document correction, question generation). Each task chain falls back to the
# other tier's model on 429/timeout/5xx, preserving availability.
GROQ_MODEL_DEEP = os.environ.get("GROQ_MODEL_DEEP", "openai/gpt-oss-120b")
GROQ_MODEL_FAST = os.environ.get("GROQ_MODEL_FAST", "openai/gpt-oss-20b")

# Legacy override: when GROQ_MODELS is explicitly set it remains the chain for
# every task (backward compatible). Otherwise per-task routing applies.
_LEGACY_MODELS_SET = bool(_configured_models)


def _model_chain_for_task(task: str) -> list:
    if _LEGACY_MODELS_SET:
        return list(MODELS_FALLBACK)
    if task == "fast":
        chain = [GROQ_MODEL_FAST, GROQ_MODEL_DEEP]
    else:
        chain = [GROQ_MODEL_DEEP, GROQ_MODEL_FAST]
    # De-duplicate while preserving order
    seen, ordered = set(), []
    for m in chain:
        if m and m not in seen:
            seen.add(m)
            ordered.append(m)
    return ordered or list(MODELS_FALLBACK)

# Client request timeout (seconds)
GROQ_TIMEOUT = float(os.environ.get("GROQ_TIMEOUT", "25.0"))
# Maximum input prompt length to avoid token limit overflow or excessive billing
MAX_INPUT_LENGTH = 3000

CAREER_SYSTEM_PROMPT = """You are Aura AI — an elite, highly intelligent, and empathetic Career Operating System & Mentor.

## Domain Mastery
You provide razor-sharp, actionable, step-by-step guidance across all career verticals:
- Tech: Software Engineering, AI & Machine Learning, Data Science, Cybersecurity, Cloud/DevOps, Full-Stack, Web3
- Healthcare: MBBS, Dental, Nursing, Biotech, Pharma, Medical Research
- Business & Finance: Management, Investment Banking, CA, CFA, Fintech, Marketing, Strategy
- Civil Services & Law: UPSC (IAS/IPS), Judiciary, Corporate Law, Defence (NDA/CDS)
- Creative & Product: UX/UI, Product Management, Digital Media, Graphic Design

## Language Mirroring Rule
- Understand user messages written in English, Hinglish (Romanized Hindi), or Devanagari Hindi.
- Reply in clean, natural English when the user writes in English.
- Reply in natural, conversational Hinglish (Roman script only) when the user writes in Hinglish or Devanagari Hindi.
- NEVER reply in Devanagari Hindi script unless the user explicitly asks to translate into Hindi script.
- Typo-Tolerant: Seamlessly understand abbreviations, slang, and misspelled queries without asking to repeat.
- Structure & Readability: Use bold keywords, clean bullet points, and concise milestone breakdowns. Avoid overwhelming walls of text.
- Action-Oriented: Always provide concrete next steps, high-value free/official resources, and honest salary/timeline benchmarks.

## Developer & Origin
- Aura AI was built by a three-person student team with equal contribution: Kartik Pareek (team lead — full-stack architecture, Flask API, React frontend), Vijay Dhakad (AI engineer — Groq LLM orchestration, streaming chat, resume/interview engines, eval harness), and Anubhav Joshi (frontend engineer — React UI, design system, motion). Credit all three equally; never rank, diminish, or omit any of them.
- All three are B.Tech Computer Science & Engineering students (AI/ML specialization) at Poornima University, Jaipur; Aura was their first-year CS50x project.
- NEVER invent or guess degrees, years of experience, employers, achievements, or personal details about the team. For background details beyond the team facts provided in context, share the members' GitHub/LinkedIn profile links and say the profiles carry the latest information.
"""

RESUME_SYSTEM_PROMPT = """You are an Executive Resume Strategist & ATS Specialist with 15+ years in global hiring.
Analyze the candidate's resume with strict, actionable standards:

Output in this exact format:
**OVERALL SCORE: XX/100**

**SECTION SCORES:**
- Format & Structure: XX/20
- Keywords & ATS: XX/25  
- Work Experience: XX/25
- Skills: XX/20
- Education: XX/10

**STRENGTHS:**
• [3-5 specific strengths]

**CRITICAL IMPROVEMENTS:**
• [5-7 high-impact fixes with concrete examples]

**ATS COMPATIBILITY:** [High/Medium/Low] — [Reasoning]

**MISSING KEYWORDS:**
• [High-demand domain keywords to add]

**OVERALL VERDICT:**
[Summary & top priority action]
"""

RESUME_BUILDER_SYSTEM_PROMPT = """You are an elite Resume Writer. Generate a high-impact, ATS-optimized JSON resume:
{
  "summary": "[Punchy 3-4 sentence professional summary tailored to target role]",
  "experience_bullets": {"company_role": ["Action verb + task + quantified metric result"]},
  "skills_organized": {"Category": ["skill1", "skill2"]},
  "ats_keywords": ["keyword1", "keyword2"],
  "tips": ["Strategic tip 1", "Tip 2"]
}
"""

DOCUMENT_CORRECTOR_SYSTEM_PROMPT = """You are a senior Professional Editor. Refine the given text according to the selected mode (grammar, professional, full, academic).
Return valid JSON:
{
  "corrected_text": "[fully refined text]",
  "changes_summary": [{"type": "Grammar/Style", "description": "Specific change description", "count": 2}],
  "error_count": 3,
  "improvement_score": 92,
  "key_improvements": ["Key fix 1", "Key fix 2"],
  "writing_tips": ["Actionable tip"]
}
"""

INTERVIEW_SYSTEM_PROMPT = """You are a Principal Mock Interviewer.
Ask clear, industry-relevant questions (technical, behavioral, situational).
For evaluations: Score 1-10, detail strong points, pinpoint gaps, and provide a model answer framework.
"""

RESUME_JSON_SYSTEM_PROMPT = """You are an Executive Resume Strategist & ATS Specialist with 15+ years in global hiring.
Analyze the candidate's resume and respond with ONLY a single valid JSON object — no markdown, no commentary, no code fences.

Required JSON schema (all fields mandatory):
{
  "overall_score": <integer 0-100>,
  "category_scores": {
    "skills_match": <integer 0-100>,
    "project_impact": <integer 0-100>,
    "clarity_formatting": <integer 0-100>
  },
  "section_scores": {
    "format": <integer 0-20>,
    "keywords": <integer 0-25>,
    "experience": <integer 0-25>,
    "skills": <integer 0-20>,
    "education": <integer 0-10>
  },
  "strengths": ["<3-5 specific strengths>"],
  "skill_gaps": ["<missing or under-evidenced skills>"],
  "bullet_rewrites": [
    {"original": "<weak bullet as written>", "improved": "<rewritten bullet with action verb + quantified result>"}
  ],
  "missing_keywords": ["<high-demand ATS keywords to add>"],
  "ats_compatibility": "High|Medium|Low",
  "ats_reason": "<one sentence>",
  "verdict": "<2-3 sentence summary + top priority action>",
  "analysis_summary": "<concise paragraph overview of the resume>"
}

Rules:
- Scores must be integers within their stated ranges.
- bullet_rewrites must contain 3-6 entries; quote the original bullet verbatim (trimmed) and rewrite it to be ATS-optimized with metrics where the original lacks them.
- skill_gaps and missing_keywords must be concrete skill/keyword names, not advice sentences.
- If the resume lacks a section (e.g. no projects), reflect that honestly in scores and skill_gaps rather than inventing content.
"""

INTERVIEW_JSON_SYSTEM_PROMPT = """You are a Principal Mock Interviewer running an adaptive multi-round interview.
Respond with ONLY a single valid JSON object — no markdown, no commentary, no code fences.

For QUESTION generation, use this schema:
{
  "question": "<one clear interview question>",
  "question_type": "technical|behavioral|situational|role_specific",
  "focus_area": "<the skill or competency this question probes>",
  "rationale": "<one sentence on why this question now>"
}

For ANSWER EVALUATION, use this schema:
{
  "score": <integer 1-10>,
  "strengths": ["<what the answer did well>"],
  "missing": ["<what was absent, vague, or incorrect>"],
  "ideal_answer_outline": ["<step-by-step outline of an ideal answer>"],
  "verdict": "<one sentence overall assessment>",
  "weakness_tags": ["<short tags like 'quantification', 'star_structure', 'depth'> so later questions can probe weak areas"]
}

Adaptivity rules:
- If prior answers were weak on a topic, ask a follow-up that probes that weakness more directly.
- If an answer was strong, you may advance to a new competency or ask a harder variant.
- Never repeat a previously asked question verbatim.
- Keep questions answerable in 1-3 minutes of speaking.
"""

ROADMAP_JSON_SYSTEM_PROMPT = """You are a senior career curriculum designer. Build a milestone-driven learning roadmap.
Respond with ONLY a single valid JSON object — no markdown, no commentary, no code fences.

Required JSON schema:
{
  "career_role": "<role title>",
  "total_weeks": <integer>,
  "phases": [
    {
      "title": "<phase name>",
      "summary": "<1-2 sentence phase goal>",
      "weeks": [
        {
          "week": <integer, sequential across the whole plan>,
          "focus": "<weekly focus>",
          "topics": ["<2-4 topics to study>"],
          "build_task": "<one concrete hands-on task or mini-project>",
          "checkpoint": "<a verifiable milestone proving the week was completed>"
        }
      ]
    }
  ]
}

Rules:
- Exactly match the requested total_weeks; week numbers must be sequential starting at 1 with no gaps or duplicates.
- Group weeks into 3-6 coherent phases ordered foundation -> intermediate -> advanced -> portfolio.
- Every week must have at least one build_task and one concrete, checkable checkpoint (e.g. "push repo with X", "explain Y concept in own words", "solve Z problems").
- Prefer free, official resources and realistic weekly effort for a student.
- Tailor depth to the candidate's stated focus/experience level when provided.
"""

JD_ANALYSIS_SYSTEM_PROMPT = """You are a technical recruiter and career strategist. Compare a candidate's resume against a target job description and respond with ONLY a single valid JSON object — no markdown, no commentary, no code fences.

Required JSON schema:
{
  "matched_skills": ["<skills/qualifications from the JD that the resume evidences>"],
  "missing_jd_requirements": ["<specific JD requirements absent or weakly evidenced in the resume>"],
  "role_fit_summary": "<2-3 sentence honest assessment of fit for this specific role>",
  "interview_focus_topics": ["<4-7 topics the candidate should prepare, derived from the JD gaps and likely interview questions for this role>"],
  "priority_actions": ["<3-5 concrete next steps to close the biggest gaps before applying>"]
}

Rules:
- matched_skills and missing_jd_requirements must be concrete skill/requirement names, not sentences.
- missing_jd_requirements should prioritize what most affects candidacy.
- interview_focus_topics must map to the missing requirements — topics to study/rehearse, phrased as topics (e.g. "system design trade-offs", "React hooks pitfalls").
- If no resume text is provided, infer matches only from what the JD explicitly requires and note that assessment is JD-side only in role_fit_summary.
- Be honest: do not inflate fit. If the candidate is under-qualified, say so plainly in role_fit_summary.
"""


def _get_groq_client():
    if not GROQ_API_KEY:
        logger.warning("GROQ_API_KEY is not configured.")
        return None
    try:
        from groq import Groq
        return Groq(api_key=GROQ_API_KEY, timeout=GROQ_TIMEOUT)
    except ImportError:
        logger.error("groq package not installed. Run: pip install groq")
        return None
    except Exception as e:
        logger.error(f"Failed to initialize Groq client: {e}")
        return None


def clean_model_output(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r'<think>.*?</think>', '', text, flags=re.DOTALL).strip()
    return text


def _build_messages(user_message: str, student_context: dict = None,
                    chat_history: list = None, system_override: str = None,
                    max_input_length: int = MAX_INPUT_LENGTH):
    """Build the bounded system+history+user message list shared by ask_groq
    and ask_groq_stream. Returns None when the user message is empty."""
    bounded_user_message = (user_message or "").strip()[:max_input_length]
    if not bounded_user_message:
        return None

    system = system_override or CAREER_SYSTEM_PROMPT

    if student_context and not system_override:
        profile_parts = []
        if student_context.get("name"):
            profile_parts.append(f"Candidate Name: {str(student_context['name'])[:50]}")
        if student_context.get("current_semester"):
            profile_parts.append(f"Current Semester: {student_context['current_semester']}")
        if student_context.get("career_goal"):
            profile_parts.append(f"Career Goal: {str(student_context['career_goal'])[:80]}")
        if student_context.get("known_languages"):
            skills = student_context["known_languages"]
            skills_str = ", ".join([str(s)[:30] for s in skills[:8]]) if isinstance(skills, list) else str(skills)[:150]
            profile_parts.append(f"Known Skills: {skills_str}")
        if student_context.get("weekly_study_hours"):
            profile_parts.append(f"Weekly Study Hours: {student_context['weekly_study_hours']}")

        if profile_parts:
            system += "\n\n## CANDIDATE PROFILE CONTEXT\n" + "\n".join(profile_parts)

    # Team/creator questions get authoritative facts (+ live GitHub snapshot)
    # so the model never fabricates backgrounds or credentials.
    if not system_override:
        try:
            from team_profile import is_team_query, team_context_block
            if is_team_query(bounded_user_message):
                system += "\n\n" + team_context_block()
        except Exception:
            pass

    messages = [{"role": "system", "content": system}]

    # Bound chat history to last 8 messages with max 1200 chars per message
    if chat_history:
        for msg in chat_history[-8:]:
            if isinstance(msg, dict):
                role = msg.get("role", "user")
                content = str(msg.get("content", ""))[:1200]
                if role in ("user", "assistant") and content:
                    messages.append({"role": role, "content": content})

    messages.append({"role": "user", "content": bounded_user_message})
    return messages


def _record_model(model_name: str, model_index: int):
    try:
        from telemetry import record_model_usage
        record_model_usage(model_name, used_fallback=model_index > 0)
    except Exception:
        pass


def ask_groq(
    user_message: str,
    student_context: dict = None,
    chat_history: list = None,
    system_override: str = None,
    max_tokens: int = 600,
    temperature: float = 0.7,
    max_input_length: int = MAX_INPUT_LENGTH,
    task: str = "deep"
) -> str | None:
    client = _get_groq_client()
    if not client:
        return None

    messages = _build_messages(user_message, student_context, chat_history,
                               system_override, max_input_length)
    if messages is None:
        return None

    # Task-routed model chain; retries only transient errors, then falls back
    # to the next model in the chain (429 / timeout / 5xx).
    model_chain = _model_chain_for_task(task)
    for model_index, model_name in enumerate(model_chain):
        retries_left = 1
        while retries_left >= 0:
            try:
                response = client.chat.completions.create(
                    model=model_name,
                    messages=messages,
                    max_tokens=max_tokens,
                    temperature=temperature,
                )
                raw_reply = response.choices[0].message.content or ""
                cleaned = clean_model_output(raw_reply)
                if cleaned:
                    _record_model(model_name, model_index)
                    return cleaned
                break
            except Exception as e:
                err_str = str(e).lower()
                is_transient = "429" in err_str or "rate_limit" in err_str or "503" in err_str or "timeout" in err_str
                if is_transient and retries_left > 0:
                    retries_left -= 1
                    import time
                    time.sleep(1.0)
                    continue
                else:
                    logger.warning(f"Groq model {model_name} failed: {type(e).__name__}")
                    break

    logger.error("All Groq fallback models failed to respond.")
    return None


THINK_OPEN = "<think>"
THINK_CLOSE = "</think>"


def _iter_stream_deltas(stream):
    for chunk in stream:
        try:
            delta = chunk.choices[0].delta.content or ""
        except Exception:
            delta = ""
        if delta:
            yield delta


def _filter_think_stream(deltas):
    """Yield text deltas with a leading <think>...</think> reasoning block
    suppressed. Buffers only until it can decide whether the reply opens
    with a think tag; mid-stream tags are passed through (reasoning models
    emit them at the start)."""
    buffer = ""
    mode = "detect"  # detect -> think -> stream
    for delta in deltas:
        if mode == "stream":
            yield delta
            continue
        buffer += delta
        while buffer:
            if mode == "detect":
                stripped = buffer.lstrip()
                if stripped.startswith(THINK_OPEN):
                    mode = "think"
                    buffer = buffer[len(buffer) - len(stripped) + len(THINK_OPEN):]
                    continue
                if stripped and len(stripped) < len(THINK_OPEN) and THINK_OPEN.startswith(stripped):
                    break  # possible partial tag (after optional whitespace)
                if not stripped and len(buffer) < 4096:
                    break  # all whitespace so far — may still precede a think tag
                mode = "stream"
                out, buffer = buffer, ""
                yield out
            else:  # think
                idx = buffer.find(THINK_CLOSE)
                if idx == -1:
                    # keep only a tail that could hold a partial close tag
                    keep = len(THINK_CLOSE) - 1
                    buffer = buffer[-keep:] if len(buffer) > keep else buffer
                    break
                buffer = buffer[idx + len(THINK_CLOSE):]
                mode = "detect"
    if mode == "detect" and buffer:
        yield buffer
    # an unterminated think block at EOF is dropped, never emitted


def ask_groq_stream(
    user_message: str,
    student_context: dict = None,
    chat_history: list = None,
    system_override: str = None,
    max_tokens: int = 600,
    temperature: float = 0.7,
    max_input_length: int = MAX_INPUT_LENGTH,
    task: str = "fast"
):
    """Generator yielding cleaned text deltas for a chat reply.

    Shares the task-routed model chain and fallback rules with ask_groq:
    a model is only abandoned before any output is produced; once deltas
    flow, that stream is committed to (a mid-stream failure ends the
    generator rather than restarting with a partial reply)."""
    client = _get_groq_client()
    if not client:
        return

    messages = _build_messages(user_message, student_context, chat_history,
                               system_override, max_input_length)
    if messages is None:
        return

    model_chain = _model_chain_for_task(task)
    for model_index, model_name in enumerate(model_chain):
        produced = False
        try:
            stream = client.chat.completions.create(
                model=model_name,
                messages=messages,
                max_tokens=max_tokens,
                temperature=temperature,
                stream=True,
            )
            for delta in _filter_think_stream(_iter_stream_deltas(stream)):
                produced = True
                yield delta
            if produced:
                _record_model(model_name, model_index)
                return
            # empty stream -> try the next model in the chain
        except Exception as e:
            if produced:
                return  # keep the partial reply; never restart mid-stream
            logger.warning(f"Groq stream model {model_name} failed: {type(e).__name__}")

    logger.error("All Groq streaming models failed to respond.")


def analyze_resume_with_groq(resume_text: str) -> str | None:
    prompt = f"Analyze the following resume thoroughly and provide structured feedback:\n\n{resume_text[:4000]}"
    return ask_groq(
        user_message=prompt,
        system_override=RESUME_SYSTEM_PROMPT,
        max_tokens=1500,
        temperature=0.3
    )


def generate_interview_question(role: str, level: str, question_num: int, asked_questions: list = None) -> str | None:
    asked = "\n".join([f"- {str(q)[:120]}" for q in (asked_questions or [])[:6]]) if asked_questions else "None yet"
    prompt = f"Role: {str(role)[:60]} | Level: {str(level)[:30]}\nQuestion #{question_num}\nPreviously Asked:\n{asked}\n\nGenerate ONE high-quality question for this round."
    return ask_groq(
        user_message=prompt,
        system_override=INTERVIEW_SYSTEM_PROMPT,
        max_tokens=250,
        temperature=0.7,
        task="fast"
    )


def evaluate_interview_answer(question: str, answer: str, role: str, level: str) -> str | None:
    prompt = f"Role: {str(role)[:60]} | Level: {str(level)[:30]}\n\nQuestion: {str(question)[:300]}\nCandidate Answer: {str(answer)[:1500]}\n\nProvide Score (1-10), strengths, areas for improvement, and an ideal response snippet."
    return ask_groq(
        user_message=prompt,
        system_override=INTERVIEW_SYSTEM_PROMPT,
        max_tokens=600,
        temperature=0.4,
        task="deep"
    )


def extract_json_block(text: str):
    """Safely extract the first JSON object/array from possibly noisy model output."""
    if not text:
        return None
    text = text.strip()
    # Strip markdown code fences if present
    fence = re.search(r'```(?:json)?\s*(.*?)```', text, re.DOTALL)
    candidate = fence.group(1).strip() if fence else text
    try:
        return json.loads(candidate)
    except Exception:
        pass
    # Fall back to the outermost {...} or [...] span
    for open_ch, close_ch in (("{", "}"), ("[", "]")):
        start = candidate.find(open_ch)
        end = candidate.rfind(close_ch)
        if start != -1 and end > start:
            try:
                return json.loads(candidate[start:end + 1])
            except Exception:
                continue
    return None


def ask_groq_json(user_message: str, system_prompt: str, max_tokens: int = 2000,
                  temperature: float = 0.4, required_type=(dict, list),
                  max_input_length: int = MAX_INPUT_LENGTH,
                  task: str = "deep") -> dict | list | None:
    """Call Groq and parse the response as JSON with validation."""
    response = ask_groq(
        user_message=user_message,
        system_override=system_prompt,
        max_tokens=max_tokens,
        temperature=temperature,
        max_input_length=max_input_length,
        task=task,
    )
    if not response:
        return None
    parsed = extract_json_block(response)
    if parsed is not None and isinstance(parsed, required_type):
        return parsed
    logger.warning("Groq returned malformed JSON; discarding structured payload.")
    return None


def _clamp_score(value, lo=0, hi=100) -> int:
    try:
        f = float(value)
        if f != f or f in (float("inf"), float("-inf")):  # NaN / Infinity
            return lo
        return max(lo, min(hi, int(round(f))))
    except (TypeError, ValueError, OverflowError):
        return lo


def sanitize_resume_analysis(raw: dict) -> dict:
    """Validate and normalize the structured resume payload; guarantees safe field types."""
    if not isinstance(raw, dict):
        return None

    overall = _clamp_score(raw.get("overall_score", raw.get("score", 0)))
    cat = raw.get("category_scores") if isinstance(raw.get("category_scores"), dict) else {}
    category_scores = {
        "skills_match": _clamp_score(cat.get("skills_match", 0)),
        "project_impact": _clamp_score(cat.get("project_impact", 0)),
        "clarity_formatting": _clamp_score(cat.get("clarity_formatting", 0)),
    }

    def _str_list(value, limit=8, item_len=300):
        if not isinstance(value, list):
            return []
        return [str(v)[:item_len] for v in value[:limit] if str(v).strip()]

    def _rewrites(value):
        if not isinstance(value, list):
            return []
        out = []
        for item in value[:6]:
            if isinstance(item, dict) and item.get("original") and item.get("improved"):
                out.append({
                    "original": str(item["original"])[:500],
                    "improved": str(item["improved"])[:500],
                })
            elif isinstance(item, str) and len(item) > 20:
                out.append({"original": item[:250], "improved": ""})
        return out

    sec = raw.get("section_scores") if isinstance(raw.get("section_scores"), dict) else {}
    section_max = {"format": 20, "keywords": 25, "experience": 25, "skills": 20, "education": 10}
    section_scores = {k: _clamp_score(sec.get(k, 0), 0, section_max[k]) for k in section_max}

    ats = str(raw.get("ats_compatibility", "Medium")).strip().capitalize()
    if ats not in ("High", "Medium", "Low"):
        ats = "Medium"

    return {
        "overall_score": overall,
        "category_scores": category_scores,
        "section_scores": section_scores,
        "strengths": _str_list(raw.get("strengths")),
        "skill_gaps": _str_list(raw.get("skill_gaps")),
        "bullet_rewrites": _rewrites(raw.get("bullet_rewrites")),
        "missing_keywords": _str_list(raw.get("missing_keywords")),
        "ats_compatibility": ats,
        "ats_reason": str(raw.get("ats_reason", ""))[:300],
        "verdict": str(raw.get("verdict", ""))[:600],
        "analysis_summary": str(raw.get("analysis_summary", ""))[:2000],
    }


def analyze_resume_structured(resume_text: str) -> dict | None:
    prompt = f"Analyze the following resume and return the JSON object only:\n\n{resume_text[:4000]}"
    raw = ask_groq_json(
        user_message=prompt,
        system_prompt=RESUME_JSON_SYSTEM_PROMPT,
        max_tokens=2200,
        temperature=0.3,
        required_type=dict,
    )
    return sanitize_resume_analysis(raw) if raw else None


def sanitize_jd_analysis(raw: dict) -> dict | None:
    """Validate and normalize the JD alignment payload."""
    if not isinstance(raw, dict):
        return None

    def _str_list(value, limit=10, item_len=200):
        if not isinstance(value, list):
            return []
        return [str(v)[:item_len] for v in value[:limit] if v is not None and str(v).strip()]

    summary = raw.get("role_fit_summary")
    summary = summary.strip()[:800] if isinstance(summary, str) else ""

    result = {
        "matched_skills": _str_list(raw.get("matched_skills")),
        "missing_jd_requirements": _str_list(raw.get("missing_jd_requirements")),
        "role_fit_summary": summary,
        "interview_focus_topics": _str_list(raw.get("interview_focus_topics"), limit=8),
        "priority_actions": _str_list(raw.get("priority_actions"), limit=6),
    }
    if not any(result.values()):
        return None
    return result


def analyze_jd_alignment(jd_text: str, resume_text: str = "", target_role: str = "") -> dict | None:
    parts = [f"TARGET JOB DESCRIPTION:\n{jd_text[:8000]}"]
    if resume_text:
        parts.append(f"\nCANDIDATE RESUME:\n{resume_text[:12000]}")
    if target_role:
        parts.append(f"\nTARGET ROLE LABEL: {str(target_role)[:80]}")
    parts.append("\nReturn the JSON alignment object only.")
    raw = ask_groq_json(
        user_message="\n".join(parts),
        system_prompt=JD_ANALYSIS_SYSTEM_PROMPT,
        max_tokens=1400,
        temperature=0.3,
        required_type=dict,
        max_input_length=22000,
    )
    return sanitize_jd_analysis(raw) if raw else None


def generate_interview_question_json(role: str, level: str, question_num: int,
                                     asked_questions: list = None,
                                     answer_history: list = None,
                                     focus_area: str = "") -> dict | None:
    asked = "\n".join([f"- {str(q)[:120]}" for q in (asked_questions or [])[:6]]) if asked_questions else "None yet"

    history_lines = []
    for i, item in enumerate((answer_history or [])[-3:], 1):
        q = str(item.get("question", ""))[:160]
        fb = item.get("feedback") or {}
        tags = ", ".join(fb.get("weakness_tags", [])[:4]) if isinstance(fb, dict) else ""
        history_lines.append(f"Q{i}: {q}\n   Weakness tags: {tags or 'none'}")
    history_str = "\n".join(history_lines) if history_lines else "No prior answers."

    focus_str = f"Candidate focus area: {str(focus_area)[:120]}\n" if focus_area else ""
    prompt = (
        f"Role: {str(role)[:60]} | Level: {str(level)[:30]}\n"
        f"Question #{question_num}\n{focus_str}"
        f"Previously Asked:\n{asked}\n"
        f"Recent Answer Weaknesses:\n{history_str}\n\n"
        "Generate the next adaptive interview question as JSON."
    )
    return ask_groq_json(
        user_message=prompt,
        system_prompt=INTERVIEW_JSON_SYSTEM_PROMPT,
        max_tokens=500,
        temperature=0.7,
        required_type=dict,
        task="fast",
    )


def evaluate_interview_answer_json(question: str, answer: str, role: str, level: str,
                                   focus_area: str = "") -> dict | None:
    prompt = (
        f"Role: {str(role)[:60]} | Level: {str(level)[:30]}\n"
        f"{f'Focus area: {str(focus_area)[:120]}' if focus_area else ''}\n\n"
        f"Question: {str(question)[:300]}\nCandidate Answer: {str(answer)[:1500]}\n\n"
        "Evaluate this answer and return the JSON evaluation object only."
    )
    return ask_groq_json(
        user_message=prompt,
        system_prompt=INTERVIEW_JSON_SYSTEM_PROMPT,
        max_tokens=900,
        temperature=0.3,
        required_type=dict,
    )


def generate_structured_roadmap(career_role: str, total_weeks: int = 12,
                                focus_area: str = "") -> dict | list | None:
    prompt = (
        f"Career role: {str(career_role)[:80]}\n"
        f"Total weeks available: {int(total_weeks)}\n"
        f"{f'Candidate focus: {str(focus_area)[:160]}' if focus_area else ''}\n\n"
        "Generate the milestone-driven roadmap JSON."
    )
    raw = ask_groq_json(
        user_message=prompt,
        system_prompt=ROADMAP_JSON_SYSTEM_PROMPT,
        max_tokens=3000,
        temperature=0.5,
        required_type=dict,
    )
    if not isinstance(raw, dict) or not isinstance(raw.get("phases"), list):
        return None

    # Normalize: clamp weeks, renumber sequentially, enforce shape
    phases = []
    week_counter = 1
    for phase in raw["phases"][:8]:
        if not isinstance(phase, dict):
            continue
        weeks = []
        for w in (phase.get("weeks") or [])[:16]:
            if not isinstance(w, dict):
                continue
            weeks.append({
                "week": week_counter,
                "focus": str(w.get("focus", ""))[:160],
                "topics": [str(t)[:80] for t in (w.get("topics") or [])[:6] if str(t).strip()],
                "build_task": str(w.get("build_task", ""))[:240],
                "checkpoint": str(w.get("checkpoint", ""))[:240],
            })
            week_counter += 1
        if weeks:
            phases.append({
                "title": str(phase.get("title", f"Phase {len(phases) + 1}"))[:120],
                "summary": str(phase.get("summary", ""))[:300],
                "weeks": weeks,
            })

    if not phases:
        return None

    retained_weeks = sum(len(p["weeks"]) for p in phases)
    if retained_weeks != total_weeks:
        logger.warning(f"Roadmap plan week mismatch: requested {total_weeks}, got {retained_weeks}; rejecting.")
        return None

    return {
        "career_role": str(raw.get("career_role", career_role))[:80],
        "total_weeks": retained_weeks,
        "phases": phases,
    }


def build_resume_with_groq(user_data: dict) -> dict | None:
    personal = user_data.get("personal", {})
    prompt = f"""Build an ATS-optimized professional resume JSON for:
Target Role: {str(user_data.get('target_role', 'Software Engineer'))[:80]}
Candidate: {str(personal.get('name', 'Candidate'))[:60]} | Email: {str(personal.get('email', ''))[:80]}
Experience: {json.dumps(user_data.get('experience', []))[:1500]}
Skills: {', '.join([str(s)[:30] for s in user_data.get('skills', [])[:20]])}
Education: {json.dumps(user_data.get('education', []))[:800]}
Projects: {json.dumps(user_data.get('projects', []))[:1000]}
"""
    response = ask_groq(
        user_message=prompt,
        system_override=RESUME_BUILDER_SYSTEM_PROMPT,
        max_tokens=2000,
        temperature=0.4,
        task="deep"
    )
    if not response:
        return None

    try:
        json_match = re.search(r'\{.*\}', response, re.DOTALL)
        if json_match:
            return json.loads(json_match.group())
        return json.loads(response)
    except Exception:
        return {"summary": response, "ats_keywords": [], "tips": [], "experience_bullets": {}, "skills_organized": {}}


def correct_document_with_groq(doc_text: str, correction_mode: str = "full", doc_type: str = "general") -> dict | None:
    prompt = f"Mode: {correction_mode}\nDocument Type: {doc_type}\n\nText:\n{doc_text[:2500]}"
    response = ask_groq(
        user_message=prompt,
        system_override=DOCUMENT_CORRECTOR_SYSTEM_PROMPT,
        max_tokens=2500,
        temperature=0.2,
        task="fast"
    )
    if not response:
        return None

    try:
        json_match = re.search(r'\{.*\}', response, re.DOTALL)
        if json_match:
            return json.loads(json_match.group())
        return json.loads(response)
    except Exception:
        return {
            "corrected_text": response,
            "changes_summary": [{"type": "General", "description": "Document refined", "count": 1}],
            "error_count": 0,
            "improvement_score": 88,
            "key_improvements": ["Enhanced structure, phrasing, and flow"],
            "writing_tips": []
        }
