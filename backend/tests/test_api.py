"""API integration tests: they call the real endpoints through FastAPI's TestClient."""
import io

OLD_POLICY = """Customer Refund Policy
Customers can request a full refund within 30 days of purchase.
Cash refunds are allowed for purchases below $200.
The VPN procedure in this section is deprecated."""

NEW_POLICY = """Customer Refund Policy
Customers can request a full refund within 14 days of purchase.
Cash refunds are not allowed for purchases below $200."""


def _create(client, headers, title, content, effective_date, department="Customer Service"):
    resp = client.post("/api/documents/text", headers=headers, json={
        "title": title, "content": content, "department": department, "category": "Policy",
        "effective_date": effective_date,
    })
    assert resp.status_code == 201, resp.text
    return resp.json()


# ---------------------------------------------------------------- auth
def test_register_login_and_me(client):
    resp = client.post("/api/auth/register", json={
        "full_name": "New User", "email": "New@Example.com", "password": "Secret@123"})
    assert resp.status_code == 201
    body = resp.json()
    assert body["user"]["role"] == "analyst"
    assert body["user"]["email"] == "new@example.com"

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"})
    assert me.status_code == 200 and me.json()["full_name"] == "New User"

    dup = client.post("/api/auth/register", json={
        "full_name": "Again", "email": "new@example.com", "password": "Secret@123"})
    assert dup.status_code == 409


def test_login_rejects_bad_password(client):
    resp = client.post("/api/auth/login", json={"email": "admin@test.com", "password": "wrong-password"})
    assert resp.status_code == 401


def test_protected_endpoint_requires_token(client):
    assert client.get("/api/documents").status_code == 401
    assert client.get("/api/documents", headers={"Authorization": "Bearer invalid"}).status_code == 401


def test_viewer_cannot_upload(client, viewer_headers):
    resp = client.post("/api/documents/text", headers=viewer_headers, json={
        "title": "Test", "content": "Some content for the test document.", "department": "HR", "category": "Policy"})
    assert resp.status_code == 403


# ---------------------------------------------------------------- demo requests
def test_demo_request_public_submit_and_admin_view(client, admin_headers, viewer_headers):
    payload = {"full_name": "Jane Doe", "email": "jane@corp.com", "company": "Corp", "job_role": "IT & Engineering",
               "company_size": "51-200", "message": "Hello"}
    resp = client.post("/api/public/demo-requests", json=payload)
    assert resp.status_code == 201
    assert client.post("/api/public/demo-requests", json={**payload, "email": "not-an-email"}).status_code == 422
    # junk text is rejected by the server even if the browser checks are bypassed
    junk = "ef&elNKOg/@A|!M7q>8|{jXNL28^,/gyi6PA3EzYO|M_Spa`Q"
    for field, bad in [("job_role", junk), ("job_role", "Chief Technology Officer"), ("full_name", "Jon"), ("full_name", "Jane123"),
                       ("full_name", "Jane  Doe"), ("full_name", " Jane Doe"), ("company", "Acme Inc."),
                       ("email", "jane@corp.io"), ("email", "jane corp.com"), ("company_size", "lots")]:
        assert client.post("/api/public/demo-requests", json={**payload, field: bad}).status_code == 422, field

    listed = client.get("/api/demo-requests", headers=admin_headers)
    assert listed.status_code == 200 and listed.json()[0]["company"] == "Corp"
    assert client.get("/api/demo-requests", headers=viewer_headers).status_code == 403

    rid = listed.json()[0]["id"]
    upd = client.patch(f"/api/demo-requests/{rid}", headers=admin_headers, json={"status": "contacted"})
    assert upd.json()["status"] == "contacted"
    # admins get a notification about the new request
    assert client.get("/api/notifications/unread-count", headers=admin_headers).json()["count"] >= 1


# ---------------------------------------------------------------- detection pipeline
def test_outdated_and_conflict_detection(client, admin_headers):
    old = _create(client, admin_headers, "Refund Policy 2023", OLD_POLICY, "2023-01-01")
    new = _create(client, admin_headers, "Refund Policy 2025", NEW_POLICY, "2025-01-01")

    outdated = client.get("/api/outdated", headers=admin_headers).json()
    methods = {o["detection_method"] for o in outdated}
    assert "numeric_change" in methods, outdated
    assert "explicit_marker" in methods
    numeric = next(o for o in outdated if o["detection_method"] == "numeric_change")
    assert numeric["document_id"] == old["id"]
    assert numeric["newer_document_id"] == new["id"]
    assert "30 days" in numeric["statement"] and "14 days" in numeric["current_statement"]

    conflicts = client.get("/api/conflicts", headers=admin_headers).json()
    types = {c["conflict_type"] for c in conflicts}
    assert "numeric" in types
    assert "policy" in types, conflicts

    detail = client.get(f"/api/documents/{old['id']}", headers=admin_headers).json()
    assert detail["status"] == "outdated"
    assert detail["risk_score"] > 0
    assert any(f["is_outdated"] for f in detail["facts"])

    actions = client.get("/api/actions", headers=admin_headers).json()
    assert any(a["source_type"] == "outdated" for a in actions)


def test_resolving_finding_updates_status_and_survives_reanalysis(client, admin_headers):
    old = _create(client, admin_headers, "Refund Policy 2023", OLD_POLICY, "2023-01-01")
    _create(client, admin_headers, "Refund Policy 2025", NEW_POLICY, "2025-01-01")
    items = client.get("/api/outdated", headers=admin_headers, params={"document_id": old["id"]}).json()
    for item in items:
        resp = client.patch(f"/api/outdated/{item['id']}", headers=admin_headers, json={"status": "resolved"})
        assert resp.status_code == 200

    assert client.get(f"/api/documents/{old['id']}", headers=admin_headers).json()["status"] == "active"
    run = client.post("/api/analysis/run", headers=admin_headers).json()
    assert run["documents_analyzed"] == 2
    still = client.get("/api/outdated", headers=admin_headers, params={"status": "open", "document_id": old["id"]})
    assert [o for o in still.json() if o["document_id"] == old["id"]] == []


def test_dependency_graph_and_impact(client, admin_headers):
    old = _create(client, admin_headers, "Refund Policy 2023", OLD_POLICY, "2023-01-01")
    faq = _create(client, admin_headers, "Support FAQ",
                  "Support FAQ\nCustomers can request a full refund within 30 days of purchase. "
                  "See Refund Policy 2023 for details.", "2024-01-01")
    graph = client.get("/api/dependencies/graph", headers=admin_headers).json()
    assert {n["id"] for n in graph["nodes"]} == {old["id"], faq["id"]}
    relations = {(e["source"], e["target"], e["relation_type"]) for e in graph["edges"]}
    assert (faq["id"], old["id"], "references") in relations
    impact = client.get(f"/api/dependencies/impact/{old['id']}", headers=admin_headers).json()
    assert faq["id"] in [a["id"] for a in impact["affected"]]


def test_assistant_prefers_current_information(client, admin_headers):
    _create(client, admin_headers, "Refund Policy 2023", OLD_POLICY, "2023-01-01")
    _create(client, admin_headers, "Refund Policy 2025", NEW_POLICY, "2025-01-01")
    resp = client.post("/api/assistant/ask", headers=admin_headers,
                       json={"question": "How many days do customers have to request a full refund?"})
    assert resp.status_code == 200
    body = resp.json()
    assert "14 days" in body["answer"]
    assert body["sources"]
    assert any("OUTDATED" in w for w in body["warnings"])


def test_file_upload_txt_docx_pdf(client, admin_headers):
    import fitz
    from docx import Document as Docx

    files = []
    files.append(("policy.txt", b"Leave Policy\nEmployees get 20 days of paid leave per year.", "text/plain"))
    buf = io.BytesIO()
    d = Docx()
    d.add_paragraph("Employees get 24 days of paid leave per year.")
    d.save(buf)
    files.append(("policy.docx", buf.getvalue(),
                  "application/vnd.openxmlformats-officedocument.wordprocessingml.document"))
    pdf = fitz.open()
    page = pdf.new_page()
    page.insert_text((72, 72), "Employees get 26 days of paid leave per year.")
    files.append(("policy.pdf", pdf.tobytes(), "application/pdf"))

    for name, data, mime in files:
        resp = client.post("/api/documents/upload", headers=admin_headers, files={"file": (name, data, mime)},
                           data={"department": "Human Resources", "category": "Policy", "title": f"Leave {name}",
                                 "effective_date": "2025-01-01"})
        assert resp.status_code == 201, resp.text
        assert resp.json()["chunk_count"] >= 1

    bad = client.post("/api/documents/upload", headers=admin_headers, files={"file": ("x.exe", b"MZ", "application/octet-stream")},
                      data={"department": "HR", "category": "Policy", "title": "Bad file", "effective_date": "2025-01-01"})
    assert bad.status_code == 400
    listing = client.get("/api/documents", headers=admin_headers, params={"search": "policy"}).json()
    assert listing["total"] == 3


def test_dashboard_risk_and_audit(client, admin_headers):
    _create(client, admin_headers, "Refund Policy 2023", OLD_POLICY, "2023-01-01")
    _create(client, admin_headers, "Refund Policy 2025", NEW_POLICY, "2025-01-01")
    stats = client.get("/api/dashboard/stats", headers=admin_headers).json()
    assert stats["total_documents"] == 2
    assert stats["outdated_count"] >= 1
    assert 0 <= stats["knowledge_health_score"] <= 100
    assert len(stats["findings_trend"]) == 14

    risk = client.get("/api/risk/overview", headers=admin_headers).json()
    assert risk["documents"][0]["risk_score"] >= risk["documents"][-1]["risk_score"]
    assert risk["by_department"][0]["department"] == "Customer Service"

    logs = client.get("/api/audit-logs", headers=admin_headers).json()
    assert logs["total"] >= 2
    assert {"upload", "analyze"} <= {log["action"] for log in logs["items"]}


def test_actions_crud_and_notification(client, admin_headers, viewer_headers):
    users = client.get("/api/users", headers=admin_headers).json()
    viewer = next(u for u in users if u["role"] == "viewer")
    resp = client.post("/api/actions", headers=admin_headers, json={
        "title": "Update FAQ", "description": "Fix refund days", "priority": "high", "assigned_to_id": viewer["id"]})
    assert resp.status_code == 201
    aid = resp.json()["id"]
    upd = client.patch(f"/api/actions/{aid}", headers=admin_headers, json={"status": "completed"})
    assert upd.json()["status"] == "completed" and upd.json()["completed_at"]
    notes = client.get("/api/notifications", headers=viewer_headers).json()
    assert notes and notes[0]["title"].startswith("New corrective action")
    assert client.post("/api/notifications/read-all", headers=viewer_headers).json()["updated"] >= 1
    assert client.delete(f"/api/actions/{aid}", headers=admin_headers).status_code == 204


def test_user_management_and_settings(client, admin_headers, viewer_headers):
    resp = client.post("/api/users", headers=admin_headers, json={
        "full_name": "Mia Manager", "email": "mia@test.com", "password": "Manager@123", "role": "manager"})
    assert resp.status_code == 201
    uid = resp.json()["id"]
    assert client.patch(f"/api/users/{uid}", headers=admin_headers, json={"is_active": False}).json()["is_active"] is False
    assert client.post("/api/auth/login", json={"email": "mia@test.com", "password": "Manager@123"}).status_code == 403
    assert client.post("/api/users", headers=viewer_headers, json={
        "full_name": "X Y", "email": "x@test.com", "password": "12345678"}).status_code == 403

    settings = client.get("/api/settings", headers=admin_headers).json()
    assert settings["similarity_threshold"] == 0.6
    settings["stale_after_days"] = 365
    assert client.put("/api/settings", headers=admin_headers, json=settings).json()["stale_after_days"] == 365


def test_api_push_integration(client, admin_headers):
    integ = client.post("/api/integrations", headers=admin_headers, json={
        "name": "CMS", "type": "api_push", "config": {}, "department": "Compliance", "category": "Policy"}).json()
    assert integ["api_key"]
    bad = client.post(f"/api/integrations/{integ['id']}/push", headers={"X-Integration-Key": "wrong"},
                      json={"title": "Pushed doc", "content": "Data must be retained for 7 years."})
    assert bad.status_code == 401
    ok = client.post(f"/api/integrations/{integ['id']}/push", headers={"X-Integration-Key": integ["api_key"]},
                     json={"title": "Pushed doc", "content": "Data must be retained for 7 years."})
    assert ok.status_code == 201 and ok.json()["source"] == "integration"
    listed = client.get("/api/integrations", headers=admin_headers).json()
    assert listed[0]["documents_synced"] == 1


def test_global_and_semantic_search(client, admin_headers):
    _create(client, admin_headers, "Refund Policy 2025", NEW_POLICY, "2025-01-01")
    res = client.get("/api/search", headers=admin_headers, params={"q": "refund"}).json()
    assert res["documents"][0]["title"] == "Refund Policy 2025"
    sem = client.get("/api/knowledge/search", headers=admin_headers, params={"q": "refund days"}).json()
    assert sem and sem[0]["document_title"] == "Refund Policy 2025"
    facts = client.get("/api/knowledge/facts", headers=admin_headers, params={"fact_type": "duration"}).json()
    assert any(f["value_numeric"] == 14 for f in facts)


def test_delete_document_cleans_up(client, admin_headers):
    old = _create(client, admin_headers, "Refund Policy 2023", OLD_POLICY, "2023-01-01")
    new = _create(client, admin_headers, "Refund Policy 2025", NEW_POLICY, "2025-01-01")
    assert client.delete(f"/api/documents/{new['id']}", headers=admin_headers).status_code == 204
    outdated = client.get("/api/outdated", headers=admin_headers).json()
    assert all(o["newer_document_id"] != new["id"] for o in outdated)
    assert client.get(f"/api/documents/{old['id']}", headers=admin_headers).json()["status"] in ("active", "outdated")


# ---------------------------------------------------------------- registration rules
def test_register_validation_rules(client):
    good = {"full_name": "John Smith", "email": "john@example.com", "password": "Secure@123"}
    cases = {
        "full_name": ["Jo", "John1", "John_Smith", "John  Smith", "John Smith "],
        "email": ["johnexample.com", "john@example.org", "john@@example.com", "jo hn@example.com", "john@.com"],
        "password": ["Sec@1", "secure@123", "Secure@abc", "Secure1234"],
    }
    for field, values in cases.items():
        for bad in values:
            resp = client.post("/api/auth/register", json={**good, field: bad})
            assert resp.status_code == 422, (field, bad)
    # the password is never echoed back in the error response
    resp = client.post("/api/auth/register", json={**good, "password": "weakpass1"})
    assert "weakpass1" not in resp.text
    assert "one uppercase letter and one special character" in resp.text
    assert client.post("/api/auth/register", json=good).status_code == 201


# ---------------------------------------------------------------- document title + date rules
TEXT_BODY = {"content": "Customers can request a refund within 14 days.", "department": "Sales", "category": "Policy"}


def test_text_document_requires_valid_title_and_date(client, admin_headers):
    post = lambda **kw: client.post("/api/documents/text", headers=admin_headers, json={**TEXT_BODY, **kw})
    for bad_title in ["", "   ", "A", "  B  "]:
        resp = post(title=bad_title, effective_date="2025-01-01")
        assert resp.status_code == 422, bad_title
        assert "Title must contain at least 2 characters." in resp.text
    missing = post(title="Refund Policy")
    assert missing.status_code == 422 and "Effective date is required." in missing.text
    assert post(title="Refund Policy", effective_date=None).status_code == 422
    ok = post(title="  HR  ", effective_date="2025-01-01")  # 2 characters after trimming
    assert ok.status_code == 201, ok.text
    assert ok.json()["title"] == "HR"


def test_upload_requires_valid_title_and_date(client, admin_headers):
    upload = lambda data: client.post("/api/documents/upload", headers=admin_headers,
                                      files={"file": ("policy.txt", b"Refunds are accepted within 14 days.", "text/plain")},
                                      data={"department": "Sales", "category": "Policy", **data})
    assert upload({"effective_date": "2025-01-01"}).status_code == 422  # no title
    single = upload({"title": "X", "effective_date": "2025-01-01"})
    assert single.status_code == 422 and "Title must contain at least 2 characters." in single.text
    no_date = upload({"title": "Refund Policy"})
    assert no_date.status_code == 422 and "Effective date is required." in no_date.text
    assert upload({"title": "QA", "effective_date": "2025-01-01"}).status_code == 201


def test_effective_date_cannot_be_cleared_on_edit(client, admin_headers):
    doc = _create(client, admin_headers, "Refund Policy 2025", NEW_POLICY, "2025-01-01")
    url = f"/api/documents/{doc['id']}"
    assert client.patch(url, headers=admin_headers, json={"effective_date": None}).status_code == 422
    assert client.patch(url, headers=admin_headers, json={"title": "A"}).status_code == 422
    assert client.patch(url, headers=admin_headers, json={"version": "2.0"}).status_code == 200  # date untouched
