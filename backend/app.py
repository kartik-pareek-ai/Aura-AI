import os
import uuid
import json
import logging
import time
from collections import defaultdict
from pathlib import Path
from datetime import datetime
from flask import Flask, request, jsonify, send_from_directory, Response, stream_with_context
from flask_cors import CORS
import sys

import telemetry

# Structured server-side logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("aura.api")

sys.path.insert(0, str(Path(__file__).parent))

_env_path = Path(__file__).parent / ".env"
if _env_path.exists():
    with open(_env_path) as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())

from chat_engine import process_message, process_message_stream, get_welcome_message
from resume_analyzer import (
    analyze_resume,
    extract_text_from_file,
    is_allowed_file,
    MIN_RESUME_TEXT_CHARS,
    MAX_RESUME_TEXT_CHARS,
)
from resume_builder import build_resume
from doc_corrector import correct_document
from interview_engine import start_interview_session, get_next_question, evaluate_answer
import history_store


def create_app():
    app = Flask(__name__)

    app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "aura-ai-portfolio-secret-2025")
    # Strict upload limit: 4MB request cap — covers a 3MB file plus bounded
    # multipart/form overhead. Individual file payloads are still capped at
    # 3MB inside each upload handler.
    app.config["MAX_CONTENT_LENGTH"] = 4 * 1024 * 1024

    # CORS Configuration
    # In production, ALLOWED_ORIGINS or FRONTEND_URL specifies the exact allowed domain(s)
    allowed_origins_env = os.environ.get("ALLOWED_ORIGINS") or os.environ.get("FRONTEND_URL")
    if allowed_origins_env:
        origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]
        CORS(app, origins=origins, supports_credentials=True)
        logger.info(f"CORS restricted to configured origins: {origins}")
    else:
        dev_origins = [
            "http://localhost:5173",
            "http://localhost:5174",
            "http://127.0.0.1:5173",
            "http://127.0.0.1:5174",
            "http://localhost:3000"
        ]
        CORS(app, origins=dev_origins, supports_credentials=True)
        logger.info("CORS initialized with standard local development origins.")

    # Trust X-Forwarded-For only when the deployment explicitly opts in via
    # TRUST_PROXY=true (e.g. Render/nginx in front). Otherwise client-supplied
    # forwarding headers are ignored and the socket peer address is used.
    trust_proxy = os.environ.get("TRUST_PROXY", "").lower() in ("1", "true", "yes")
    if trust_proxy:
        try:
            from werkzeug.middleware.proxy_fix import ProxyFix
            app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
            logger.info("ProxyFix enabled: trusting one proxy hop for client IP (TRUST_PROXY=true).")
        except Exception as e:
            logger.warning(f"ProxyFix unavailable, falling back to remote_addr: {e}")

    # In-memory IP Rate Limiter
    # Note: Current deployment uses instance-local rate limiting.
    # A distributed Redis-backed limiter would be appropriate if the application is later scaled across multiple backend instances.
    _rate_limit_store = defaultdict(lambda: defaultdict(list))

    def _client_ip() -> str:
        # After ProxyFix, request.remote_addr already reflects the real client.
        # Without it, remote_addr is the direct peer (safe default).
        return request.remote_addr or "unknown"

    def check_rate_limit(action: str, max_requests: int = 30, window_seconds: int = 60) -> bool:
        ip = _client_ip()
        now = time.time()
        requests_list = _rate_limit_store[action][ip]
        # Drop timestamps older than window
        valid_requests = [t for t in requests_list if now - t < window_seconds]
        _rate_limit_store[action][ip] = valid_requests
        if len(valid_requests) >= max_requests:
            logger.warning(f"Rate limit exceeded for IP {ip} on action '{action}' ({len(valid_requests)}/{max_requests})")
            return False
        valid_requests.append(now)
        return True

    # Ephemeral in-memory interview session store with auto-expiry
    interview_sessions = {}
    interview_timestamps = {}

    def prune_stale_interviews():
        now = time.time()
        stale_ids = [iid for iid, ts in interview_timestamps.items() if now - ts > 1800]  # 30 min expiry
        for iid in stale_ids:
            interview_sessions.pop(iid, None)
            interview_timestamps.pop(iid, None)

    # -------------------------------------------------------------------------
    # Request tracing & telemetry
    # -------------------------------------------------------------------------
    @app.before_request
    def _trace_begin():
        request.request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request._started_at = time.time()
        telemetry.begin_model_call()

    def _log_safe(value) -> str:
        # Escape control characters so request-derived fields cannot forge log lines
        return "".join(ch if ch.isprintable() else f"\\x{ord(ch):02X}" for ch in str(value))

    @app.after_request
    def _trace_end(response):
        latency_ms = (time.time() - getattr(request, "_started_at", time.time())) * 1000
        response.headers["X-Request-ID"] = getattr(request, "request_id", "")
        # Bounded bucket identity: registered URL rule, or one fixed bucket for unmatched paths
        route_key = getattr(getattr(request, "url_rule", None), "rule", None) or "unmatched"
        telemetry.record_request(request.method, route_key, response.status_code, latency_ms)

        model_info = telemetry.current_model_info()
        # Structured log — never includes request/response bodies or user content
        logger.info(
            "request_id=%s method=%s path=%s status=%s latency_ms=%.1f model=%s fallback=%s",
            _log_safe(getattr(request, "request_id", "-")),
            _log_safe(request.method),
            _log_safe(request.path),
            response.status_code,
            latency_ms,
            _log_safe((model_info or {}).get("model", "-")),
            (model_info or {}).get("fallback", False),
        )
        return response

    # -------------------------------------------------------------------------
    # Health & System Endpoints
    # -------------------------------------------------------------------------
    @app.route("/api/metrics", methods=["GET"])
    def metrics():
        return jsonify({"service": "Aura AI", "metrics": telemetry.snapshot()})

    @app.route("/api/status", methods=["GET"])
    def root():
        return jsonify({
            "service": "Aura AI Production API",
            "version": "2.5.0",
            "status": "operational",
            "architecture": "stateless_browser_storage"
        })

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({
            "status": "healthy",
            "version": "2.5.0",
            "timestamp": datetime.utcnow().isoformat()
        })

    # Compatibility stubs for legacy auth checks
    @app.route("/api/auth/me", methods=["GET"])
    def get_me():
        return jsonify({"user": None, "authenticated": False, "guest": True})

    @app.route("/api/auth/logout", methods=["POST"])
    def logout():
        return jsonify({"message": "Logged out successfully."})

    # -------------------------------------------------------------------------
    # Chat & Session Endpoints (Completely Stateless)
    # -------------------------------------------------------------------------
    @app.route("/api/session/new", methods=["POST"])
    def new_session():
        session_id = str(uuid.uuid4())
        welcome = get_welcome_message()
        return jsonify({
            "session_id": session_id,
            "message": welcome,
            "session": {
                "session_id": session_id,
                "title": "New Conversation",
                "name": None,
                "current_semester": 1,
                "career_goal": None,
                "known_languages": [],
                "weekly_study_hours": 10,
                "profiling_step": 0,
                "profiling_complete": False
            }
        })

    @app.route("/api/chat", methods=["POST"])
    def chat():
        # Rate limit: 30 requests per minute per IP
        if not check_rate_limit("chat", max_requests=30, window_seconds=60):
            return jsonify({
                "error": "Rate limit exceeded. Please wait a few seconds before sending another message."
            }), 429

        data = request.get_json() or {}
        user_text = (data.get("message") or "").strip()
        session_id = (data.get("session_id") or str(uuid.uuid4())).strip()
        chat_history = data.get("chat_history") or []
        session_data = data.get("session_data") or {}

        if not user_text:
            return jsonify({"error": "Message cannot be empty."}), 400

        # Protect against excessive payload length (max 2,000 characters)
        if len(user_text) > 2000:
            return jsonify({"error": "Message is too long (maximum 2,000 characters)."}), 400

        try:
            # Bound history to last 10 messages
            safe_history = []
            for msg in chat_history[-10:]:
                if isinstance(msg, dict) and "role" in msg and "content" in msg:
                    safe_history.append({
                        "role": "user" if msg["role"] == "user" else "assistant",
                        "content": str(msg["content"])[:1500]
                    })

            response_text, updated_session = process_message(user_text, session_data, safe_history)

            return jsonify({
                "session_id": session_id,
                "message": response_text,
                "session": updated_session,
                "timestamp": datetime.utcnow().isoformat()
            })
        except Exception as e:
            logger.error(f"Error generating chat response: {e}")
            return jsonify({
                "message": "⚠️ AI response could not be generated at this moment. Please retry in a few seconds.",
                "timestamp": datetime.utcnow().isoformat()
            }), 200

    @app.route("/api/chat/stream", methods=["POST"])
    def chat_stream():
        """NDJSON streaming variant of /api/chat — same validation and rate
        limit. Emits {"t":"delta","d":...} chunks then a final
        {"t":"done",...} event carrying the full message and session state."""
        if not check_rate_limit("chat", max_requests=30, window_seconds=60):
            return jsonify({
                "error": "Rate limit exceeded. Please wait a few seconds before sending another message."
            }), 429

        data = request.get_json() or {}
        user_text = (data.get("message") or "").strip()
        session_id = (data.get("session_id") or str(uuid.uuid4())).strip()
        chat_history = data.get("chat_history") or []
        session_data = data.get("session_data") or {}

        if not user_text:
            return jsonify({"error": "Message cannot be empty."}), 400
        if len(user_text) > 2000:
            return jsonify({"error": "Message is too long (maximum 2,000 characters)."}), 400

        safe_history = []
        for msg in chat_history[-10:]:
            if isinstance(msg, dict) and "role" in msg and "content" in msg:
                safe_history.append({
                    "role": "user" if msg["role"] == "user" else "assistant",
                    "content": str(msg["content"])[:1500]
                })

        def generate():
            accumulated = ""
            try:
                for chunk in process_message_stream(user_text, session_data, safe_history):
                    accumulated += chunk
                    yield json.dumps({"t": "delta", "d": chunk}) + "\n"
                yield json.dumps({
                    "t": "done",
                    "session_id": session_id,
                    "message": accumulated,
                    "session": session_data,
                    "timestamp": datetime.utcnow().isoformat()
                }) + "\n"
            except Exception as e:
                logger.error(f"Error streaming chat response: {e}")
                yield json.dumps({
                    "t": "error",
                    "error": "AI response could not be generated at this moment. Please retry in a few seconds.",
                    "timestamp": datetime.utcnow().isoformat()
                }) + "\n"

        return Response(
            stream_with_context(generate()),
            mimetype="application/x-ndjson",
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
        )

    # -------------------------------------------------------------------------
    # Resume Analyzer & Builder
    # -------------------------------------------------------------------------
    @app.route("/api/resume/analyze", methods=["POST"])
    def analyze_resume_route():
        # Rate limit: 5 resume analyses per minute per IP
        if not check_rate_limit("resume_upload", max_requests=5, window_seconds=60):
            return jsonify({"error": "Resume analysis rate limit reached. Please wait a minute before uploading again."}), 429

        try:
            if 'file' in request.files:
                file = request.files['file']
                if not file or file.filename == '':
                    return jsonify({"error": "No file selected."}), 400
                file_content = file.read()
                if len(file_content) > 3 * 1024 * 1024:
                    return jsonify({"error": "File exceeds the 3MB maximum size limit."}), 413
                result = analyze_resume(file_content=file_content, filename=file.filename)
            elif request.is_json:
                data = request.get_json() or {}
                resume_text = (data.get("text") or "").strip()
                if not resume_text:
                    return jsonify({"error": "Resume text is empty."}), 400
                result = analyze_resume(resume_text=resume_text)
            else:
                return jsonify({"error": "Invalid request. Provide a file upload or JSON payload with 'text'."}), 400

            if "error" in result and result.get("score", 0) == 0:
                return jsonify(result), 422
            return jsonify(result)
        except Exception as e:
            logger.error(f"Resume analysis failure: {e}")
            return jsonify({"error": "Failed to analyze resume. Please verify the document and try again."}), 500

    # -------------------------------------------------------------------------
    # Resume text extraction (preview before analysis)
    # -------------------------------------------------------------------------
    @app.route("/api/resume/extract", methods=["POST"])
    def resume_extract():
        if not check_rate_limit("resume_extract", max_requests=10, window_seconds=60):
            return jsonify({"error": "Too many extraction requests. Please wait a moment."}), 429

        file = request.files.get("file")
        if not file or not file.filename:
            return jsonify({"error": "No file selected."}), 400
        if not is_allowed_file(file.filename):
            return jsonify({"error": "Unsupported file format. Please upload a PDF, DOCX, or TXT file."}), 400

        content = file.read()
        if len(content) > 3 * 1024 * 1024:
            return jsonify({"error": "File exceeds the 3MB maximum size limit."}), 413

        try:
            text = extract_text_from_file(content, file.filename)
        except Exception as e:
            logger.warning(f"Resume extraction failed for {file.filename}: {e}")
            text = ""

        if len(text.strip()) < MIN_RESUME_TEXT_CHARS:
            return jsonify({
                "error": "Could not extract readable text from this file. It may be a scanned image, password-protected, or corrupted — try pasting the text directly."
            }), 422

        bounded = text.strip()[:MAX_RESUME_TEXT_CHARS]
        return jsonify({
            "filename": file.filename[:200],
            "text": bounded,
            "char_count": len(bounded),
        })

    # -------------------------------------------------------------------------
    # Anonymous workspace history (progress tracking)
    # -------------------------------------------------------------------------
    def _workspace_id():
        ws = request.headers.get("X-Workspace-Id", "")
        return ws if history_store.valid_workspace_id(ws) else None

    @app.route("/api/history", methods=["GET"])
    def history_list():
        ws = _workspace_id()
        if not ws:
            return jsonify({"error": "Missing or invalid X-Workspace-Id header."}), 400
        kind = request.args.get("kind") or None
        if kind and kind not in history_store.ALLOWED_KINDS:
            return jsonify({"error": "Unknown history kind."}), 400
        try:
            limit = int(request.args.get("limit", 50))
        except (TypeError, ValueError):
            limit = 50
        return jsonify({"events": history_store.list_events(ws, kind=kind, limit=limit)})

    @app.route("/api/history", methods=["POST"])
    def history_record():
        if not check_rate_limit("history_write", max_requests=30, window_seconds=60):
            return jsonify({"error": "History write rate limit reached."}), 429
        ws = _workspace_id()
        if not ws:
            return jsonify({"error": "Missing or invalid X-Workspace-Id header."}), 400
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400
        kind = data.get("kind")
        payload = data.get("payload")
        if not isinstance(kind, str):
            return jsonify({"error": "kind must be a string."}), 400
        try:
            event_id = history_store.record_event(ws, kind, payload)
        except ValueError as e:
            return jsonify({"error": str(e)}), 400
        return jsonify({"id": event_id, "stored": True}), 201

    @app.route("/api/history", methods=["DELETE"])
    def history_clear():
        ws = _workspace_id()
        if not ws:
            return jsonify({"error": "Missing or invalid X-Workspace-Id header."}), 400
        deleted = history_store.clear_workspace(ws)
        return jsonify({"deleted": deleted})

    @app.route("/api/resume/build", methods=["POST"])
    def build_resume_route():
        if not check_rate_limit("resume_build", max_requests=8, window_seconds=60):
            return jsonify({"error": "Resume generation rate limit reached. Please wait a moment."}), 429

        data = request.get_json() or {}
        if not data:
            return jsonify({"error": "No profile data provided."}), 400

        try:
            result = build_resume(data)
            return jsonify(result)
        except Exception as e:
            logger.error(f"Resume builder failure: {e}")
            return jsonify({"error": "Failed to generate resume. Please try again."}), 500

    # -------------------------------------------------------------------------
    # Job Description Alignment
    # -------------------------------------------------------------------------
    @app.route("/api/jd/analyze", methods=["POST"])
    def analyze_jd_route():
        if not check_rate_limit("jd_analyze", max_requests=8, window_seconds=60):
            return jsonify({"error": "JD analysis rate limit reached. Please wait a moment."}), 429

        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify({"error": "Request body must be a JSON object."}), 400

        def _field(name, max_len=None):
            value = data.get(name)
            if value is None:
                return ""
            if not isinstance(value, str):
                return None
            value = value.strip()
            return value[:max_len] if max_len else value

        jd_text = _field("jd_text")
        resume_text = _field("resume_text")
        target_role = _field("target_role", 80)
        if jd_text is None or resume_text is None or target_role is None:
            return jsonify({"error": "jd_text, resume_text, and target_role must be strings."}), 400
        resume_text = resume_text or ""
        target_role = target_role or ""

        if len(jd_text) < 100:
            return jsonify({"error": "Job description is too short. Paste the full JD (at least 100 characters)."}), 400
        if len(jd_text) > 8000:
            return jsonify({"error": "Job description exceeds maximum length (8,000 characters)."}), 400
        if resume_text and len(resume_text) < 50:
            return jsonify({"error": "Resume text is too short to compare against the JD."}), 400
        if len(resume_text) > 12000:
            resume_text = resume_text[:12000]

        try:
            from groq_client import analyze_jd_alignment
            result = analyze_jd_alignment(jd_text[:8000], resume_text, target_role)
            if not result:
                return jsonify({"error": "AI analysis service is temporarily busy. Please retry in a few moments."}), 503
            return jsonify(result)
        except Exception as e:
            logger.error(f"JD analysis failure: {e}")
            return jsonify({"error": "Failed to analyze job description. Please try again."}), 500

    # -------------------------------------------------------------------------
    # Document Corrector
    # -------------------------------------------------------------------------
    @app.route("/api/document/correct", methods=["POST"])
    def correct_document_route():
        if not check_rate_limit("doc_correct", max_requests=10, window_seconds=60):
            return jsonify({"error": "Document correction rate limit reached. Please wait a moment."}), 429

        correction_mode = "full"
        doc_type = "general"

        try:
            if 'file' in request.files:
                file = request.files['file']
                if file.filename == '':
                    return jsonify({"error": "No file selected."}), 400
                correction_mode = request.form.get('correction_mode', 'full')
                doc_type = request.form.get('doc_type', 'general')
                file_content = file.read()
                if len(file_content) > 3 * 1024 * 1024:
                    return jsonify({"error": "File exceeds the 3MB maximum size limit."}), 413
                result = correct_document(file_content=file_content, filename=file.filename, correction_mode=correction_mode, doc_type=doc_type)
            elif request.is_json:
                data = request.get_json() or {}
                doc_text = (data.get("text") or "").strip()
                if not doc_text:
                    return jsonify({"error": "Document text is required."}), 400
                if len(doc_text) > 8000:
                    return jsonify({"error": "Document text exceeds maximum length (8,000 characters)."}), 400
                correction_mode = data.get('correction_mode', 'full')
                doc_type = data.get('doc_type', 'general')
                result = correct_document(doc_text=doc_text, correction_mode=correction_mode, doc_type=doc_type)
            else:
                return jsonify({"error": "Send JSON with 'text' field or upload a file."}), 400

            return jsonify(result)
        except Exception as e:
            logger.error(f"Document correction error: {e}")
            return jsonify({"error": "Failed to process document."}), 500

    # -------------------------------------------------------------------------
    # Mock Interview
    # -------------------------------------------------------------------------
    @app.route("/api/interview/start", methods=["POST"])
    def interview_start():
        if not check_rate_limit("interview_start", max_requests=10, window_seconds=60):
            return jsonify({"error": "Interview rate limit reached. Please wait a moment."}), 429

        prune_stale_interviews()
        data = request.get_json() or {}
        role = str(data.get("role", "Software Engineer"))[:60]
        if not role.strip():
            return jsonify({"error": "Role cannot be empty."}), 400
        level = str(data.get("level", "Fresher"))[:30]
        focus_area = str(data.get("focus_area", ""))[:160]

        interview_id = str(uuid.uuid4())
        session = start_interview_session(role, level, focus_area)
        interview_sessions[interview_id] = session
        interview_timestamps[interview_id] = time.time()
        result = get_next_question(session)

        return jsonify({
            "interview_id": interview_id,
            "role": role,
            "level": level,
            "total_questions": session["total_questions"],
            **result
        })

    @app.route("/api/interview/answer", methods=["POST"])
    def interview_answer():
        if not check_rate_limit("interview_answer", max_requests=25, window_seconds=60):
            return jsonify({"error": "Please wait a moment before submitting another answer."}), 429

        data = request.get_json() or {}
        interview_id = (data.get("interview_id") or "").strip()
        answer = (data.get("answer") or "").strip()

        if not interview_id or not answer:
            return jsonify({"error": "interview_id and answer are required."}), 400

        prune_stale_interviews()
        if interview_id not in interview_sessions:
            return jsonify({"error": "Interview session expired or not found. Please start a new interview."}), 404

        try:
            session = interview_sessions[interview_id]
            result = evaluate_answer(session, answer)

            if result.get("error"):
                return jsonify(result), 400

            interview_timestamps[interview_id] = time.time()

            if result.get("completed"):
                interview_sessions.pop(interview_id, None)
                interview_timestamps.pop(interview_id, None)
                return jsonify(result)

            next_q = get_next_question(session)
            return jsonify({**result, **next_q})
        except Exception as e:
            logger.error(f"Interview evaluation error: {e}")
            return jsonify({"error": "Failed to evaluate answer. Please try again."}), 500

    # -------------------------------------------------------------------------
    # Careers, Roadmaps, and Recommendations (Stateless)
    # -------------------------------------------------------------------------
    @app.route("/api/careers", methods=["GET"])
    def get_careers():
        try:
            from roadmap_engine.roadmap_generator import get_all_roles_summary
            return jsonify({"careers": get_all_roles_summary()})
        except Exception as e:
            logger.error(f"Careers list error: {e}")
            return jsonify({"careers": []})

    @app.route("/api/roadmap", methods=["POST"])
    def get_roadmap():
        try:
            from roadmap_engine.roadmap_generator import generate_roadmap
            data = request.get_json() or {}
            roadmap = generate_roadmap(
                data.get("career_role", "data_scientist"),
                data.get("current_semester", 1),
                data.get("known_skills", [])
            )
            return jsonify(roadmap)
        except Exception as e:
            logger.error(f"Roadmap generator error: {e}")
            return jsonify({"error": "Failed to generate roadmap."}), 500

    @app.route("/api/roadmap/plan", methods=["POST"])
    def get_milestone_plan():
        if not check_rate_limit("roadmap_plan", max_requests=10, window_seconds=60):
            return jsonify({"error": "Roadmap generation rate limit reached. Please wait a moment."}), 429

        try:
            from roadmap_engine.structured_planner import generate_milestone_plan
            data = request.get_json() or {}
            career_role = str(data.get("career_role", "data_scientist"))[:60]
            if not career_role.strip():
                return jsonify({"error": "career_role cannot be empty."}), 400
            total_weeks = data.get("total_weeks", 12)
            try:
                total_weeks = int(total_weeks)
            except (TypeError, ValueError):
                total_weeks = 12
            focus_area = str(data.get("focus_area", ""))[:160]

            plan = generate_milestone_plan(career_role, total_weeks, focus_area)
            if plan.get("error"):
                return jsonify(plan), 404
            return jsonify(plan)
        except Exception as e:
            logger.error(f"Milestone plan error: {e}")
            return jsonify({"error": "Failed to generate milestone plan."}), 500

    @app.route("/api/recommendations", methods=["POST"])
    def get_recommendations():
        try:
            from roadmap_engine.recommendation_engine import get_recommendations as _get_recs
            data = request.get_json() or {}
            recs = _get_recs(
                data.get("career_role", "data_scientist"),
                data.get("current_semester", 1),
                data.get("missing_skills", []),
                data.get("prefer_free", True)
            )
            return jsonify(recs)
        except Exception as e:
            logger.error(f"Recommendations error: {e}")
            return jsonify({"error": "Failed to generate recommendations."}), 500

    @app.route("/api/skill-gap", methods=["POST"])
    def skill_gap():
        try:
            from nlp_module.intent_engine import get_skill_gap
            data = request.get_json() or {}
            gap = get_skill_gap(data.get("user_skills", []), data.get("target_role", "data_scientist"))
            return jsonify(gap)
        except Exception as e:
            logger.error(f"Skill gap analysis error: {e}")
            return jsonify({"error": "Failed to compute skill gap."}), 500

    # Global payload too large error handler
    @app.errorhandler(413)
    def request_entity_too_large(error):
        return jsonify({"error": "Upload size exceeds the limit. Please upload a smaller document."}), 413

    # Global 404 handler
    @app.errorhandler(404)
    def not_found(error):
        return jsonify({"error": "Resource not found."}), 404

    # Global 500 handler to protect stack traces
    @app.errorhandler(500)
    def internal_error(error):
        return jsonify({"error": "An unexpected server error occurred. Please try again later."}), 500

    # Serve the built React frontend when frontend/dist exists (production Docker deploys)
    dist_dir = Path(__file__).parent.parent / "frontend" / "dist"
    if dist_dir.is_dir():
        logger.info(f"Serving frontend build from {dist_dir}")

        @app.route("/", defaults={"path": ""})
        @app.route("/<path:path>")
        def serve_frontend(path):
            if path.startswith("api/"):
                return jsonify({"error": "Resource not found."}), 404
            candidate = dist_dir / path
            if path and candidate.is_file():
                return send_from_directory(dist_dir, path)
            return send_from_directory(dist_dir, "index.html")

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    print(f"Aura AI Backend running on port {port}")
    app.run(host="0.0.0.0", port=port, debug=False)
