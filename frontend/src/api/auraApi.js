import { getWorkspaceId } from '../utils/workspace'

// VITE_API_URL may be a full URL (https://api.example.com) or a bare host
// (api.example.com) when injected from a deploy platform. Normalize both,
// and fall back to same-origin relative /api when unset.
const rawApiUrl = (import.meta.env?.VITE_API_URL || '').trim().replace(/\/+$/, '')
const API_ROOT = rawApiUrl && !/^https?:\/\//i.test(rawApiUrl) ? `https://${rawApiUrl}` : rawApiUrl
const BASE = API_ROOT ? `${API_ROOT}/api` : '/api'
const TIMEOUT_MS = 45000

const ALLOWED_EXTENSIONS = ['.pdf', '.docx', '.txt']
const MAX_UPLOAD_BYTES = 3 * 1024 * 1024 // 3MB limit

async function call(path, options = {}) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

    const headers = {
        'Content-Type': 'application/json',
        ...(options.headers || {})
    }

    try {
        const res = await fetch(BASE + path, {
            ...options,
            headers,
            signal: controller.signal,
        })
        clearTimeout(timer)

        if (!res.ok) {
            let errMsg = `Server error (${res.status})`
            try {
                const e = await res.json()
                errMsg = e.error || e.message || errMsg
            } catch (_) {}
            throw new Error(errMsg)
        }
        return res.json()
    } catch (err) {
        clearTimeout(timer)
        if (err.name === 'AbortError') throw new Error('Request timed out. Please retry in a few moments.')
        throw err
    }
}

function validateFile(file) {
    if (!file) throw new Error('No file selected.')
    if (file.size > MAX_UPLOAD_BYTES) {
        throw new Error('File exceeds the 3MB maximum size limit. Please upload a smaller document.')
    }
    const name = file.name.toLowerCase()
    const hasValidExt = ALLOWED_EXTENSIONS.some(ext => name.endsWith(ext))
    if (!hasValidExt) {
        throw new Error('Unsupported file format. Please upload a PDF, DOCX, or TXT file.')
    }
}

export const auraApi = {
    newSession: () => call('/session/new', { method: 'POST' }),

    sendMessage: (sessionId, message, chatHistory = [], sessionData = {}) => call('/chat', {
        method: 'POST',
        body: JSON.stringify({
            session_id: sessionId,
            message,
            chat_history: chatHistory.slice(-10),
            session_data: sessionData
        }),
    }),

    // NDJSON streaming variant of /chat — resolves with the final "done"
    // payload ({session_id, message, session, timestamp}); onDelta receives
    // the accumulated reply text on every delta event.
    sendMessageStream: async (sessionId, message, chatHistory = [], sessionData = {}, onDelta = null) => {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

        let res
        try {
            res = await fetch(BASE + '/chat/stream', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    session_id: sessionId,
                    message,
                    chat_history: chatHistory.slice(-10),
                    session_data: sessionData
                }),
                signal: controller.signal,
            })
        } catch (err) {
            clearTimeout(timer)
            if (err.name === 'AbortError') throw new Error('Request timed out. Please retry in a few moments.')
            throw err
        }

        if (!res.ok || !res.body) {
            clearTimeout(timer)
            let errMsg = `Server error (${res.status})`
            try { const e = await res.json(); errMsg = e.error || errMsg } catch (_) {}
            throw new Error(errMsg)
        }

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let accumulated = ''
        let donePayload = null
        let streamError = null

        const handleLine = (line) => {
            if (!line) return
            let ev
            try { ev = JSON.parse(line) } catch (_) { return }
            if (ev.t === 'delta' && typeof ev.d === 'string') {
                accumulated += ev.d
                if (onDelta) onDelta(accumulated)
            } else if (ev.t === 'done') {
                donePayload = ev
            } else if (ev.t === 'error') {
                streamError = new Error(ev.error || 'Stream failed.')
            }
        }

        try {
            while (true) {
                const { done, value } = await reader.read()
                if (done) break
                buffer += decoder.decode(value, { stream: true })
                let idx
                while ((idx = buffer.indexOf('\n')) >= 0) {
                    handleLine(buffer.slice(0, idx).trim())
                    buffer = buffer.slice(idx + 1)
                }
            }
            buffer += decoder.decode()
            if (buffer.trim()) handleLine(buffer.trim())
        } catch (err) {
            clearTimeout(timer)
            if (err.name === 'AbortError') throw new Error('Request timed out. Please retry in a few moments.')
            throw err
        }
        clearTimeout(timer)

        if (streamError) throw streamError
        if (!donePayload) throw new Error('Stream ended before the reply completed.')
        return donePayload
    },

    analyzeResumeText: (text) => call('/resume/analyze', {
        method: 'POST',
        body: JSON.stringify({ text }),
    }),

    analyzeResumeFile: async (file) => {
        validateFile(file)
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
        try {
            const formData = new FormData()
            formData.append('file', file)
            const res = await fetch(BASE + '/resume/analyze', {
                method: 'POST',
                body: formData,
                signal: controller.signal,
            })
            clearTimeout(timer)
            if (!res.ok) {
                let errMsg = `Server error (${res.status})`
                try { const e = await res.json(); errMsg = e.error || errMsg } catch (_) {}
                throw new Error(errMsg)
            }
            return res.json()
        } catch (err) {
            clearTimeout(timer)
            if (err.name === 'AbortError') throw new Error('File upload timed out.')
            throw err
        }
    },

    extractResumeFile: async (file) => {
        validateFile(file)
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
        try {
            const formData = new FormData()
            formData.append('file', file)
            const res = await fetch(BASE + '/resume/extract', {
                method: 'POST',
                body: formData,
                signal: controller.signal,
            })
            clearTimeout(timer)
            if (!res.ok) {
                let errMsg = `Server error (${res.status})`
                try { const e = await res.json(); errMsg = e.error || errMsg } catch (_) {}
                throw new Error(errMsg)
            }
            return res.json()
        } catch (err) {
            clearTimeout(timer)
            if (err.name === 'AbortError') throw new Error('File upload timed out.')
            throw err
        }
    },

    // Anonymous workspace history (progress tracking)
    // async so localStorage/workspace failures reject the promise instead of
    // throwing synchronously — callers' .catch() handles them fire-and-forget.
    recordHistory: async (kind, payload) => call('/history', {
        method: 'POST',
        headers: { 'X-Workspace-Id': getWorkspaceId() },
        body: JSON.stringify({ kind, payload }),
    }),

    getHistory: async (kind = '', limit = 50) => {
        const qs = new URLSearchParams()
        if (kind) qs.set('kind', kind)
        qs.set('limit', String(limit))
        return call(`/history?${qs.toString()}`, {
            headers: { 'X-Workspace-Id': getWorkspaceId() },
        })
    },

    clearHistory: async () => call('/history', {
        method: 'DELETE',
        headers: { 'X-Workspace-Id': getWorkspaceId() },
    }),

    analyzeJd: ({ jdText, resumeText = '', targetRole = '' }) => call('/jd/analyze', {
        method: 'POST',
        body: JSON.stringify({ jd_text: jdText, resume_text: resumeText, target_role: targetRole }),
    }),

    buildResume: (data) => call('/resume/build', {
        method: 'POST',
        body: JSON.stringify(data),
    }),

    correctDocumentText: (text, correction_mode = 'full', doc_type = 'general') => call('/document/correct', {
        method: 'POST',
        body: JSON.stringify({ text, correction_mode, doc_type }),
    }),

    correctDocumentFile: async (file, correction_mode = 'full', doc_type = 'general') => {
        validateFile(file)
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
        try {
            const formData = new FormData()
            formData.append('file', file)
            formData.append('correction_mode', correction_mode)
            formData.append('doc_type', doc_type)
            const res = await fetch(BASE + '/document/correct', {
                method: 'POST',
                body: formData,
                signal: controller.signal,
            })
            clearTimeout(timer)
            if (!res.ok) {
                let errMsg = `Server error (${res.status})`
                try { const e = await res.json(); errMsg = e.error || errMsg } catch (_) {}
                throw new Error(errMsg)
            }
            return res.json()
        } catch (err) {
            clearTimeout(timer)
            if (err.name === 'AbortError') throw new Error('File upload timed out.')
            throw err
        }
    },

    startInterview: (role, level, focusArea = '') => call('/interview/start', {
        method: 'POST',
        body: JSON.stringify({ role, level, focus_area: focusArea }),
    }),

    submitAnswer: (interviewId, answer) => call('/interview/answer', {
        method: 'POST',
        body: JSON.stringify({ interview_id: interviewId, answer }),
    }),

    getCareers: () => call('/careers'),

    getRoadmap: (careerId, semester, skills) => call('/roadmap', {
        method: 'POST',
        body: JSON.stringify({ career_role: careerId, current_semester: semester, known_skills: skills }),
    }),

    getRoadmapPlan: (careerId, totalWeeks = 12, focusArea = '') => call('/roadmap/plan', {
        method: 'POST',
        body: JSON.stringify({ career_role: careerId, total_weeks: totalWeeks, focus_area: focusArea }),
    }),

    getRecommendations: (role, semester, skills) => call('/recommendations', {
        method: 'POST',
        body: JSON.stringify({ career_role: role, current_semester: semester, missing_skills: skills }),
    }),

    getSkillGap: (userSkills, targetRole) => call('/skill-gap', {
        method: 'POST',
        body: JSON.stringify({ user_skills: userSkills, target_role: targetRole }),
    }),

    healthCheck: () => call('/health'),
}
