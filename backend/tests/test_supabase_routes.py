import json
import os
import uuid
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import pymupdf
from fastapi.testclient import TestClient

from analysis_models import CHECKLIST_ITEMS
from main import app
from supabase_client import AuthenticatedUser, get_current_user, get_user_client


class _FakeQuery:
    def __init__(self, store: dict[str, list[dict]], table_name: str, fail_tables: set[str]):
        self.store = store
        self.table_name = table_name
        self.fail_tables = fail_tables
        self._op = "select"
        self._payload = None
        self._filters: list[tuple[str, str, object]] = []
        self._select_cols = "*"
        self._order_col: str | None = None
        self._order_desc = False
        self._limit: int | None = None

    def select(self, cols: str = "*"):
        self._op = "select"
        self._select_cols = cols
        return self

    def insert(self, payload: dict):
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload: dict):
        self._op = "update"
        self._payload = payload
        return self

    def delete(self):
        self._op = "delete"
        return self

    def eq(self, col: str, val: object):
        self._filters.append(("eq", col, val))
        return self

    def ilike(self, col: str, val: object):
        self._filters.append(("ilike", col, val))
        return self

    def order(self, col: str, desc: bool = False):
        self._order_col = col
        self._order_desc = desc
        return self

    def limit(self, count: int):
        self._limit = count
        return self

    def _matches(self, row: dict) -> bool:
        for op, col, val in self._filters:
            row_val = row.get(col)
            if op == "eq" and row_val != val:
                return False
            if op == "ilike":
                if not isinstance(row_val, str) or not isinstance(val, str):
                    return False
                if row_val.casefold() != val.casefold():
                    return False
        return True

    def execute(self):
        if self.table_name in self.fail_tables:
            raise RuntimeError(f"Simulated database failure on {self.table_name}")

        rows = self.store.setdefault(self.table_name, [])
        if self._op == "insert":
            record = dict(self._payload)
            if self.table_name not in {"saved_papers", "collection_papers"} and "id" not in record:
                record["id"] = str(uuid.uuid4())
            record.setdefault("created_at", "2026-12-06T10:00:00Z")
            if self.table_name == "saved_papers":
                record.setdefault("saved_at", "2026-12-06T10:00:00Z")
            if self.table_name == "collection_papers":
                record.setdefault("added_at", "2026-12-06T10:00:00Z")
            rows.append(record)
            return SimpleNamespace(data=[dict(record)])

        if self._op == "update":
            updated = []
            for row in rows:
                if self._matches(row):
                    row.update(self._payload)
                    updated.append(dict(row))
            return SimpleNamespace(data=updated)

        if self._op == "delete":
            kept = []
            deleted = []
            for row in rows:
                if self._matches(row):
                    deleted.append(dict(row))
                else:
                    kept.append(row)
            self.store[self.table_name] = kept
            return SimpleNamespace(data=deleted)

        # select
        matched = [dict(row) for row in rows if self._matches(row)]
        if "papers(*)" in self._select_cols:
            papers_by_id = {p["id"]: dict(p) for p in self.store.get("papers", [])}
            for row in matched:
                row["papers"] = papers_by_id.get(row.get("paper_id"))
        if self._order_col:
            matched.sort(
                key=lambda r: r.get(self._order_col) or "",
                reverse=self._order_desc,
            )
        if self._limit is not None:
            matched = matched[:self._limit]
        return SimpleNamespace(data=matched)


class _FakeAuth:
    def __init__(self, store: dict[str, list[dict]]):
        self.store = store

    def sign_up(self, payload: dict):
        email = payload["email"]
        if any(u["email"] == email for u in self.store.get("users", [])):
            raise ValueError("User already registered")
        user_id = str(uuid.uuid4())
        full_name = (payload.get("options") or {}).get("data", {}).get("full_name")
        user = SimpleNamespace(
            id=user_id,
            email=email,
            user_metadata={"full_name": full_name},
        )
        self.store.setdefault("users", []).append({
            "id": user_id,
            "email": email,
            "password": payload["password"],
            "full_name": full_name,
        })
        self.store.setdefault("profiles", []).append({
            "id": user_id,
            "email": email,
            "full_name": full_name,
        })
        session = SimpleNamespace(access_token=f"token-{user_id}", refresh_token="refresh-1")
        return SimpleNamespace(user=user, session=session)

    def sign_in_with_password(self, payload: dict):
        for u in self.store.get("users", []):
            if u["email"] == payload["email"] and u["password"] == payload["password"]:
                user = SimpleNamespace(
                    id=u["id"],
                    email=u["email"],
                    user_metadata={"full_name": u["full_name"]},
                )
                session = SimpleNamespace(
                    access_token=f"token-{u['id']}",
                    refresh_token="refresh-1",
                )
                return SimpleNamespace(user=user, session=session)
        raise ValueError("Invalid login credentials")

    def get_user(self, token: str):
        for u in self.store.get("users", []):
            if token == f"token-{u['id']}":
                return SimpleNamespace(
                    user=SimpleNamespace(
                        id=u["id"],
                        email=u["email"],
                        user_metadata={"full_name": u["full_name"]},
                    )
                )
        raise ValueError("Invalid JWT")


class _FakeSupabaseClient:
    def __init__(self, store: dict[str, list[dict]], fail_tables: set[str] | None = None):
        self.store = store
        self.fail_tables = fail_tables if fail_tables is not None else set()
        self.auth = _FakeAuth(store)

    def table(self, table_name: str):
        return _FakeQuery(self.store, table_name, self.fail_tables)


class SupabaseApiTests(unittest.TestCase):
    def setUp(self):
        self.store: dict[str, list[dict]] = {"users": [], "profiles": []}
        self.fail_tables: set[str] = set()
        self.fake_client = _FakeSupabaseClient(self.store, self.fail_tables)
        self.user1_id = str(uuid.uuid4())
        self.user2_id = str(uuid.uuid4())
        self.active_user = AuthenticatedUser(
            id=self.user1_id,
            email="researcher1@example.com",
            full_name="Researcher One",
            access_token=f"token-{self.user1_id}",
        )
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()

    def _enable_auth_override(self, user: AuthenticatedUser | None = None):
        current = user or self.active_user
        app.dependency_overrides[get_current_user] = lambda: current
        app.dependency_overrides[get_user_client] = lambda: self.fake_client

    def test_protected_endpoints_require_authentication(self):
        for method, path in (
            ("GET", "/api/auth/me"),
            ("POST", "/api/pdf/upload"),
            ("POST", "/api/analysis/"),
            ("POST", "/api/analysis/stream"),
            ("GET", "/api/papers/"),
            ("GET", "/api/analyses/"),
            ("GET", "/api/collections/"),
            ("GET", "/api/notes/"),
            ("GET", "/api/comparisons/"),
            ("GET", "/api/relationships/"),
            ("GET", "/api/relationships/graph"),
            ("GET", "/api/trends/"),
        ):
            with self.subTest(path=path):
                response = self.client.request(method, path)
                self.assertEqual(response.status_code, 401)

    def test_missing_supabase_credentials_returns_503(self):
        env_without_supabase = {
            k: v for k, v in os.environ.items()
            if k not in {"SUPABASE_URL", "SUPABASE_KEY"}
        }
        with patch.dict(os.environ, env_without_supabase, clear=True):
            login_resp = self.client.post(
                "/api/auth/login",
                json={"email": "user@example.com", "password": "password123"},
            )
            me_resp = self.client.get(
                "/api/auth/me",
                headers={"Authorization": "Bearer some-token"},
            )

        self.assertEqual(login_resp.status_code, 503)
        self.assertEqual(me_resp.status_code, 503)
        self.assertNotIn("SUPABASE_KEY=", login_resp.text)

    def test_auth_register_login_and_me_flow(self):
        with patch("auth_routes.create_supabase_client", return_value=self.fake_client), \
             patch("supabase_client.create_supabase_client", return_value=self.fake_client):
            reg = self.client.post(
                "/api/auth/register",
                json={
                    "full_name": "Ada Lovelace",
                    "email": "ada@example.com",
                    "password": "securepassword",
                },
            )
            self.assertEqual(reg.status_code, 201)
            self.assertEqual(reg.json()["user"]["email"], "ada@example.com")

            dup = self.client.post(
                "/api/auth/register",
                json={
                    "full_name": "Ada Lovelace",
                    "email": "ada@example.com",
                    "password": "securepassword",
                },
            )
            self.assertEqual(dup.status_code, 409)

            bad_login = self.client.post(
                "/api/auth/login",
                json={"email": "ada@example.com", "password": "wrong"},
            )
            self.assertEqual(bad_login.status_code, 401)

            login = self.client.post(
                "/api/auth/login",
                json={"email": "ada@example.com", "password": "securepassword"},
            )
            self.assertEqual(login.status_code, 200)
            token = login.json()["access_token"]

            me = self.client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {token}"},
            )
            self.assertEqual(me.status_code, 200)
            self.assertEqual(me.json()["full_name"], "Ada Lovelace")

    def test_paper_crud_duplicate_saved_and_csv_export(self):
        self._enable_auth_override()

        create_resp = self.client.post(
            "/api/papers/",
            json={
                "title": "Attention Is All You Need",
                "abstract": "Transformer paper.",
                "authors": ["Vaswani et al."],
                "doi": "10.48550/arXiv.1706.03762",
                "publication_year": 2017,
                "journal": "NeurIPS",
            },
        )
        self.assertEqual(create_resp.status_code, 201)
        paper_id = create_resp.json()["paper"]["id"]

        list_resp = self.client.get("/api/papers/")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(list_resp.json()["total"], 1)

        get_resp = self.client.get(f"/api/papers/{paper_id}")
        self.assertEqual(get_resp.status_code, 200)
        self.assertEqual(get_resp.json()["paper"]["title"], "Attention Is All You Need")

        dup_resp = self.client.post(
            "/api/papers/check-duplicate",
            json={"title": "attention is all you need"},
        )
        self.assertEqual(dup_resp.status_code, 200)
        self.assertTrue(dup_resp.json()["is_duplicate"])

        saved_resp = self.client.get("/api/papers/saved")
        self.assertEqual(saved_resp.status_code, 200)
        self.assertEqual(saved_resp.json()["total"], 1)

        csv_resp = self.client.get("/api/papers/export/csv")
        self.assertEqual(csv_resp.status_code, 200)
        self.assertIn("text/csv", csv_resp.headers["content-type"])
        self.assertIn("Attention Is All You Need", csv_resp.text)

        # User 2 cannot access User 1's paper
        user2 = AuthenticatedUser(
            id=self.user2_id,
            email="other@example.com",
            access_token=f"token-{self.user2_id}",
        )
        self._enable_auth_override(user2)
        other_get = self.client.get(f"/api/papers/{paper_id}")
        self.assertEqual(other_get.status_code, 404)

        # Switch back to User 1 and delete
        self._enable_auth_override(self.active_user)
        del_resp = self.client.delete(f"/api/papers/{paper_id}")
        self.assertEqual(del_resp.status_code, 200)
        self.assertEqual(self.client.get(f"/api/papers/{paper_id}").status_code, 404)

    def test_invalid_uuid_and_missing_record_responses(self):
        self._enable_auth_override()

        self.assertEqual(self.client.get("/api/papers/not-a-uuid").status_code, 400)
        self.assertEqual(self.client.get(f"/api/papers/{uuid.uuid4()}").status_code, 404)
        self.assertEqual(self.client.get("/api/analyses/bad-id").status_code, 400)
        self.assertEqual(self.client.delete(f"/api/notes/{uuid.uuid4()}").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/comparisons/{uuid.uuid4()}").status_code, 404)

    def test_analysis_crud_preserves_full_gemini_schema(self):
        self._enable_auth_override()
        paper_resp = self.client.post("/api/papers/", json={"title": "Test Paper"})
        paper_id = paper_resp.json()["paper"]["id"]

        analysis_payload = {
            "paper_id": paper_id,
            "research_title": "Test Paper",
            "authors": ["A. Researcher"],
            "abstract": "Abstract text",
            "research_problem": "Problem text",
            "research_objectives": "Objectives text",
            "methodology": "Method text",
            "algorithms_models": "Transformer",
            "dataset": "GLUE",
            "experimental_setup": "8x A100",
            "evaluation_metrics": "Accuracy",
            "results_findings": "95% accuracy",
            "limitations": "Compute cost",
            "future_scope": "Sparse attention",
            "paper_summary": "Summary text",
            "reproducibility_checklist": [
                {
                    "item": "Dataset availability",
                    "status": "Reported",
                    "evidence": "GLUE is public.",
                    "page_number": 2,
                }
            ],
            "reporting_completeness": {"percentage": 100.0, "assessable_items": 1},
            "processing_coverage": {"status": "complete", "total_chunks": 1},
        }
        create_resp = self.client.post("/api/analyses/", json=analysis_payload)
        self.assertEqual(create_resp.status_code, 201)
        created = create_resp.json()["analysis"]
        analysis_id = created["id"]
        self.assertEqual(created["reproducibility_checklist"][0]["item"], "Dataset availability")
        self.assertEqual(created["reporting_completeness"]["percentage"], 100.0)
        self.assertEqual(created["processing_coverage"]["status"], "complete")

        list_resp = self.client.get(f"/api/analyses/?paper_id={paper_id}")
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(list_resp.json()["total"], 1)

        get_resp = self.client.get(f"/api/analyses/{analysis_id}")
        self.assertEqual(get_resp.status_code, 200)

        upd_resp = self.client.put(
            f"/api/analyses/{analysis_id}",
            json={"limitations": "Updated limitation"},
        )
        self.assertEqual(upd_resp.status_code, 200)
        self.assertEqual(upd_resp.json()["analysis"]["limitations"], "Updated limitation")

        del_resp = self.client.delete(f"/api/analyses/{analysis_id}")
        self.assertEqual(del_resp.status_code, 200)
        self.assertEqual(self.client.get(f"/api/analyses/{analysis_id}").status_code, 404)

    def test_collections_notes_comparisons_relationships_graph_and_trends(self):
        self._enable_auth_override()
        p1 = self.client.post(
            "/api/papers/",
            json={
                "title": "Paper Alpha",
                "authors": ["Alice", "Bob"],
                "publication_year": 2023,
                "journal": "NeurIPS",
            },
        ).json()["paper"]["id"]
        p2 = self.client.post(
            "/api/papers/",
            json={
                "title": "Paper Beta",
                "authors": ["Alice"],
                "publication_year": 2024,
                "journal": "ICML",
            },
        ).json()["paper"]["id"]

        # Collections
        col_resp = self.client.post(
            "/api/collections/",
            json={"collection_name": "LLM Research", "description": "Core papers"},
        )
        self.assertEqual(col_resp.status_code, 201)
        col_id = col_resp.json()["collection"]["id"]

        self.assertEqual(len(self.client.get("/api/collections/").json()["collections"]), 1)
        add_col = self.client.post(f"/api/collections/{col_id}/papers", json={"paper_id": p1})
        self.assertEqual(add_col.status_code, 201)

        col_papers = self.client.get(f"/api/collections/{col_id}/papers")
        self.assertEqual(col_papers.status_code, 200)
        self.assertEqual(col_papers.json()["total"], 1)

        rem_col = self.client.delete(f"/api/collections/{col_id}/papers/{p1}")
        self.assertEqual(rem_col.status_code, 200)

        # Notes
        note_resp = self.client.post(
            "/api/notes/",
            json={"paper_id": p1, "note_title": "Key insight", "note_content": "Important note."},
        )
        self.assertEqual(note_resp.status_code, 201)
        note_id = note_resp.json()["note"]["id"]
        self.assertEqual(self.client.get("/api/notes/").json()["total"], 1)
        self.assertEqual(self.client.delete(f"/api/notes/{note_id}").status_code, 200)

        # Comparisons
        self.assertEqual(
            self.client.post(
                "/api/comparisons/",
                json={
                    "paper1_id": p1,
                    "paper2_id": p1,
                    "comparison_result": "same",
                },
            ).status_code,
            400,
        )
        comp_resp = self.client.post(
            "/api/comparisons/",
            json={
                "paper1_id": p1,
                "paper2_id": p2,
                "comparison_result": {"summary": "Both use attention."},
                "similarities": "Attention",
                "differences": "Scale",
                "missing_information": "Seeds",
            },
        )
        self.assertEqual(comp_resp.status_code, 201)
        comp_id = comp_resp.json()["comparison"]["id"]
        self.assertEqual(self.client.get("/api/comparisons/").json()["total"], 1)
        self.assertEqual(self.client.delete(f"/api/comparisons/{comp_id}").status_code, 200)

        # Relationships & Knowledge Graph JSON
        self.assertEqual(
            self.client.post(
                "/api/relationships/",
                json={
                    "source_paper_id": p1,
                    "target_paper_id": p1,
                    "relationship_type": "Cites",
                },
            ).status_code,
            400,
        )
        rel_resp = self.client.post(
            "/api/relationships/",
            json={
                "source_paper_id": p2,
                "target_paper_id": p1,
                "relationship_type": "Extends",
                "description": "Improves scaling",
            },
        )
        self.assertEqual(rel_resp.status_code, 201)
        self.assertEqual(self.client.get("/api/relationships/").json()["total"], 1)

        graph_resp = self.client.get("/api/relationships/graph")
        self.assertEqual(graph_resp.status_code, 200)
        graph_data = graph_resp.json()
        self.assertEqual(graph_data["node_count"], 2)
        self.assertEqual(graph_data["edge_count"], 1)
        self.assertEqual(graph_data["edges"][0]["relationship_type"], "Extends")

        # Trends JSON
        trends_resp = self.client.get("/api/trends/")
        self.assertEqual(trends_resp.status_code, 200)
        trends = trends_resp.json()
        self.assertEqual(trends["total_papers"], 2)
        self.assertEqual(
            trends["publications_by_year"],
            [{"year": 2023, "count": 1}, {"year": 2024, "count": 1}],
        )
        self.assertEqual(trends["top_authors"][0], {"author": "Alice", "count": 2})

    def test_database_error_returns_502_not_none(self):
        self._enable_auth_override()
        self.fail_tables.add("saved_papers")
        response = self.client.get("/api/papers/")
        self.assertEqual(response.status_code, 502)

    def test_create_paper_reports_database_failure_without_exposing_internal_error(self):
        self._enable_auth_override()
        self.fail_tables.add("papers")

        response = self.client.post("/api/papers/", json={"title": "RLS test paper"})

        self.assertEqual(response.status_code, 502)
        self.assertIn("authenticated INSERT policy", response.json()["detail"])
        self.assertNotIn("Simulated database failure", response.text)

    def test_create_paper_cleans_up_record_if_library_link_fails(self):
        self._enable_auth_override()
        self.fail_tables.add("saved_papers")

        response = self.client.post("/api/papers/", json={"title": "Orphan cleanup test"})

        self.assertEqual(response.status_code, 502)
        self.assertEqual(self.store.get("papers", []), [])

    def test_end_to_end_pdf_extract_analyze_persist_and_isolation_workflow(self):
        # 1. Authenticate User 1 and create a real PDF in memory
        self._enable_auth_override(self.active_user)
        doc = pymupdf.open()
        page = doc.new_page()
        page.insert_text((72, 72), "Code is available at https://example.test/repro.")
        doc.set_metadata({"title": "End-to-End Paper", "author": "Ada Lovelace"})
        pdf_bytes = doc.tobytes()
        doc.close()

        # 2. Extract PDF text and pages via /api/pdf/upload
        upload_resp = self.client.post(
            "/api/pdf/upload",
            files={"file": ("e2e.pdf", pdf_bytes, "application/pdf")},
        )
        self.assertEqual(upload_resp.status_code, 200)
        extracted = upload_resp.json()
        self.assertEqual(extracted["total_pages"], 1)

        # 3. Analyze extracted content via /api/analysis/ (mocked Gemini)
        mock_gemini_payload = {
            "research_title": "End-to-End Paper",
            "authors": ["Ada Lovelace"],
            "abstract": "Abstract.",
            "research_problem": "Problem.",
            "research_objectives": "Objectives.",
            "methodology": "Methodology.",
            "algorithms_models": "Model.",
            "dataset": "Dataset.",
            "experimental_setup": "Setup.",
            "evaluation_metrics": "Metrics.",
            "results_findings": "Results.",
            "limitations": "Limitations.",
            "future_scope": "Future.",
            "paper_summary": "Summary.",
            "reproducibility_checklist": [
                {
                    "item": CHECKLIST_ITEMS[2],
                    "status": "Reported",
                    "evidence": "Code is available at https://example.test/repro.",
                    "page_number": 1,
                }
            ],
        }
        fake_gemini = SimpleNamespace(
            models=SimpleNamespace(
                generate_content=lambda **kwargs: SimpleNamespace(text=json.dumps(mock_gemini_payload))
            )
        )
        with patch("gemini_service._get_client", return_value=fake_gemini):
            analysis_resp = self.client.post(
                "/api/analysis/",
                json={
                    "paper_text": extracted["full_text"],
                    "pages": extracted["pages"],
                },
            )
        self.assertEqual(analysis_resp.status_code, 200)
        analysis = analysis_resp.json()["analysis"]
        self.assertEqual(analysis["reproducibility_checklist"][2]["page_number"], 1)

        # 4. Authenticate User 1 and save paper + analysis + collection + note
        self._enable_auth_override(self.active_user)
        paper_resp = self.client.post(
            "/api/papers/",
            json={
                "title": analysis["research_title"],
                "authors": analysis["authors"],
                "abstract": analysis["abstract"],
            },
        )
        self.assertEqual(paper_resp.status_code, 201)
        paper_id = paper_resp.json()["paper"]["id"]

        save_analysis_resp = self.client.post(
            "/api/analyses/",
            json={**analysis, "paper_id": paper_id},
        )
        self.assertEqual(save_analysis_resp.status_code, 201)
        analysis_id = save_analysis_resp.json()["analysis"]["id"]

        col_id = self.client.post(
            "/api/collections/",
            json={"collection_name": "E2E Collection"},
        ).json()["collection"]["id"]
        self.assertEqual(
            self.client.post(f"/api/collections/{col_id}/papers", json={"paper_id": paper_id}).status_code,
            201,
        )
        note_id = self.client.post(
            "/api/notes/",
            json={"paper_id": paper_id, "note_title": "E2E Note", "note_content": "Verified."},
        ).json()["note"]["id"]

        # 5. Retrieve previously saved paper and analysis
        self.assertEqual(self.client.get(f"/api/papers/{paper_id}").status_code, 200)
        self.assertEqual(self.client.get(f"/api/analyses/{analysis_id}").status_code, 200)

        # 6. Verify User 2 cannot access User 1's resources
        user2 = AuthenticatedUser(
            id=self.user2_id,
            email="user2@example.com",
            access_token=f"token-{self.user2_id}",
        )
        self._enable_auth_override(user2)
        self.assertEqual(self.client.get(f"/api/papers/{paper_id}").status_code, 404)
        self.assertEqual(self.client.get(f"/api/analyses/{analysis_id}").status_code, 404)
        self.assertEqual(self.client.get(f"/api/collections/{col_id}/papers").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/notes/{note_id}").status_code, 404)


if __name__ == "__main__":
    unittest.main()
