import io
import os

import pytest

WS_ID = "test-workspace-0001"
WS_HEADERS = {"X-Workspace-Id": WS_ID}


@pytest.fixture()
def history_db(tmp_path, monkeypatch):
    """Point the history store at a temp DB for isolation."""
    import history_store
    monkeypatch.setattr(history_store, "DB_PATH", str(tmp_path / "hist.db"))
    monkeypatch.setattr(history_store, "_initialized", False)
    return history_store


# ---------------------------------------------------------------------------
# POST /api/resume/extract
# ---------------------------------------------------------------------------

def _txt_file(name="resume.txt", content=b""):
    return {"file": (io.BytesIO(content), name)}


def test_extract_txt_success(client):
    text = "John Doe\nSoftware Engineer\n" + "Python, React, SQL\n" * 10
    res = client.post("/api/resume/extract", data=_txt_file(content=text.encode()), content_type="multipart/form-data")
    assert res.status_code == 200
    body = res.get_json()
    assert body["filename"] == "resume.txt"
    assert "John Doe" in body["text"]
    assert body["char_count"] > 50


def test_extract_rejects_bad_extension(client):
    res = client.post(
        "/api/resume/extract",
        data=_txt_file(name="evil.exe", content=b"MZ" + b"\x00" * 100),
        content_type="multipart/form-data",
    )
    assert res.status_code == 400


def test_extract_rejects_missing_file(client):
    res = client.post("/api/resume/extract", data={}, content_type="multipart/form-data")
    assert res.status_code == 400


def test_extract_empty_or_scanned_returns_422(client):
    res = client.post(
        "/api/resume/extract",
        data=_txt_file(content=b"   \n  "),
        content_type="multipart/form-data",
    )
    assert res.status_code == 422
    assert "scanned" in res.get_json()["error"].lower() or "readable text" in res.get_json()["error"].lower()


def test_extract_corrupt_pdf_returns_422(client):
    res = client.post(
        "/api/resume/extract",
        data=_txt_file(name="resume.pdf", content=b"%PDF-1.4 not really a pdf"),
        content_type="multipart/form-data",
    )
    # Either extraction yields no text (422) or PyPDF2 raises -> still 422
    assert res.status_code == 422


def test_docx_zip_bomb_rejected():
    import zipfile
    from resume_analyzer import extract_text_from_file, MAX_DOCX_UNCOMPRESSED_BYTES
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("word/document.xml", "x" * (MAX_DOCX_UNCOMPRESSED_BYTES + 1))
    assert extract_text_from_file(buf.getvalue(), "bomb.docx") == ""


def test_extract_docx_roundtrip(client):
    docx = pytest.importorskip("docx")
    doc = docx.Document()
    doc.add_paragraph("Jane Smith — Data Scientist")
    doc.add_paragraph("Skills: Python, pandas, SQL, " + "machine learning " * 8)
    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)
    res = client.post(
        "/api/resume/extract",
        data=_txt_file(name="cv.docx", content=buf.getvalue()),
        content_type="multipart/form-data",
    )
    assert res.status_code == 200
    assert "Jane Smith" in res.get_json()["text"]


# ---------------------------------------------------------------------------
# /api/history persistence
# ---------------------------------------------------------------------------

def test_history_requires_workspace_header(client, history_db):
    res = client.post("/api/history", json={"kind": "resume_analysis", "payload": {"score": 80}})
    assert res.status_code == 400
    res = client.get("/api/history")
    assert res.status_code == 400


def test_history_rejects_bad_workspace_id(client, history_db):
    res = client.get("/api/history", headers={"X-Workspace-Id": "bad id!"})
    assert res.status_code == 400


def test_history_record_and_list(client, history_db):
    payload = {"score": 82, "skill_gaps": ["testing"], "verdict": "good"}
    res = client.post(
        "/api/history",
        json={"kind": "resume_analysis", "payload": payload},
        headers=WS_HEADERS,
    )
    assert res.status_code == 201

    res = client.get("/api/history", headers=WS_HEADERS)
    assert res.status_code == 200
    events = res.get_json()["events"]
    assert len(events) == 1
    assert events[0]["kind"] == "resume_analysis"
    assert events[0]["payload"]["score"] == 82

    # kind filter
    res = client.get("/api/history?kind=jd_analysis", headers=WS_HEADERS)
    assert res.get_json()["events"] == []
    res = client.get("/api/history?kind=bogus", headers=WS_HEADERS)
    assert res.status_code == 400


def test_history_workspace_isolation(client, history_db):
    client.post("/api/history", json={"kind": "interview_session", "payload": {"grade": "A"}}, headers=WS_HEADERS)
    other = {"X-Workspace-Id": "other-workspace-9"}
    res = client.get("/api/history", headers=other)
    assert res.get_json()["events"] == []


def test_history_rejects_unknown_kind_and_bad_payload(client, history_db):
    res = client.post("/api/history", json={"kind": "nonsense", "payload": {}}, headers=WS_HEADERS)
    assert res.status_code == 400
    res = client.post("/api/history", json={"kind": "resume_analysis", "payload": "not-a-dict"}, headers=WS_HEADERS)
    assert res.status_code == 400
    res = client.post("/api/history", json={"kind": "resume_analysis"}, headers=WS_HEADERS)
    assert res.status_code == 400
    # Non-string kind values must 400, not 500
    res = client.post("/api/history", json={"kind": [], "payload": {}}, headers=WS_HEADERS)
    assert res.status_code == 400
    res = client.post("/api/history", json={"kind": {}, "payload": {}}, headers=WS_HEADERS)
    assert res.status_code == 400


def test_history_oversized_payload_rejected(client, history_db):
    res = client.post(
        "/api/history",
        json={"kind": "resume_analysis", "payload": {"blob": "x" * 20000}},
        headers=WS_HEADERS,
    )
    assert res.status_code == 400


def test_history_clear(client, history_db):
    client.post("/api/history", json={"kind": "resume_analysis", "payload": {"score": 1}}, headers=WS_HEADERS)
    res = client.delete("/api/history", headers=WS_HEADERS)
    assert res.status_code == 200
    assert res.get_json()["deleted"] >= 1
    assert client.get("/api/history", headers=WS_HEADERS).get_json()["events"] == []
