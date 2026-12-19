import json
import time
import unittest
import uuid
from types import SimpleNamespace
from unittest.mock import patch

import pymupdf
from fastapi.testclient import TestClient

from main import app
from supabase_client import AuthenticatedUser, get_current_user, get_user_client
from tests.test_supabase_routes import _FakeSupabaseClient


class _FakeAuthWithRefresh(_FakeSupabaseClient):
    def __init__(self, store: dict[str, list[dict]]):
        super().__init__(store)
        orig_auth = self.auth

        def refresh_session(refresh_token: str):
            if not refresh_token or refresh_token == "bad-refresh":
                raise ValueError("Invalid refresh token")
            users = store.get("users", [])
            if not users:
                raise ValueError("No user")
            u = users[0]
            return SimpleNamespace(
                user=SimpleNamespace(
                    id=u["id"],
                    email=u["email"],
                    user_metadata={"full_name": u["full_name"]},
                ),
                session=SimpleNamespace(
                    access_token=f"token-{u['id']}",
                    refresh_token="refresh-2",
                ),
            )

        orig_auth.refresh_session = refresh_session
        orig_auth.update_user = lambda payload: SimpleNamespace(user=None)
        orig_auth.sign_out = lambda: None


class NewFeaturesTests(unittest.TestCase):
    def setUp(self):
        self.store: dict[str, list[dict]] = {"users": [], "profiles": []}
        self.fake_client = _FakeAuthWithRefresh(self.store)
        self.user_id = str(uuid.uuid4())
        self.other_user_id = str(uuid.uuid4())
        self.user = AuthenticatedUser(
            id=self.user_id,
            email="lead@example.com",
            full_name="Lead Researcher",
            access_token=f"token-{self.user_id}",
        )
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()

    def _auth(self, user: AuthenticatedUser | None = None):
        current = user or self.user
        app.dependency_overrides[get_current_user] = lambda: current
        app.dependency_overrides[get_user_client] = lambda: self.fake_client

    def test_auth_refresh_profile_update_and_logout(self):
        with patch("auth_routes.create_supabase_client", return_value=self.fake_client), \
             patch("supabase_client.create_supabase_client", return_value=self.fake_client):
            reg = self.client.post(
                "/api/auth/register",
                json={
                    "full_name": "Grace Hopper",
                    "email": "grace@example.com",
                    "password": "password123",
                },
            )
            self.assertEqual(reg.status_code, 201)
            refresh_tok = reg.json()["refresh_token"]

            ref_resp = self.client.post("/api/auth/refresh", json={"refresh_token": refresh_tok})
            self.assertEqual(ref_resp.status_code, 200)
            self.assertEqual(ref_resp.json()["refresh_token"], "refresh-2")

            bad_ref = self.client.post("/api/auth/refresh", json={"refresh_token": "bad-refresh"})
            self.assertEqual(bad_ref.status_code, 401)

            token = ref_resp.json()["access_token"]
            upd_resp = self.client.put(
                "/api/auth/me",
                json={"full_name": "Admiral Grace Hopper"},
                headers={"Authorization": f"Bearer {token}"},
            )
            self.assertEqual(upd_resp.status_code, 200)
            self.assertEqual(upd_resp.json()["full_name"], "Admiral Grace Hopper")

            out_resp = self.client.post(
                "/api/auth/logout",
                headers={"Authorization": f"Bearer {token}"},
            )
            self.assertEqual(out_resp.status_code, 200)

    def test_duplicate_prevention_bookmark_collection_rename_delete_and_note_edit(self):
        self._auth()
        p1 = self.client.post(
            "/api/papers/",
            json={"title": "LoRA Paper", "doi": "10.1000/lora", "publication_year": 2021, "journal": "ICLR"},
        )
        self.assertEqual(p1.status_code, 201)
        paper_id = p1.json()["paper"]["id"]

        # Re-posting same DOI or title does not duplicate user's saved_papers
        p1_dup = self.client.post(
            "/api/papers/",
            json={"title": "lora paper", "doi": "10.1000/LORA"},
        )
        self.assertEqual(p1_dup.status_code, 201)
        self.assertEqual(p1_dup.json()["paper"]["id"], paper_id)
        self.assertEqual(self.client.get("/api/papers/").json()["total"], 1)

        # Unbookmark & re-bookmark
        self.assertEqual(self.client.delete(f"/api/papers/{paper_id}/save").status_code, 200)
        self.assertEqual(self.client.get("/api/papers/").json()["total"], 0)
        self.assertEqual(self.client.post(f"/api/papers/{paper_id}/save").status_code, 201)
        self.assertEqual(self.client.get("/api/papers/").json()["total"], 1)

        # Collection rename + delete
        col = self.client.post(
            "/api/collections/",
            json={"collection_name": "Draft Col", "description": "Initial"},
        ).json()["collection"]
        upd_col = self.client.put(
            f"/api/collections/{col['id']}",
            json={"collection_name": "PEFT Papers", "description": "Updated"},
        )
        self.assertEqual(upd_col.status_code, 200)
        self.assertEqual(upd_col.json()["collection"]["collection_name"], "PEFT Papers")
        self.assertEqual(self.client.delete(f"/api/collections/{col['id']}").status_code, 200)
        self.assertEqual(self.client.get("/api/collections/").json()["total"], 0)

        # Note edit
        note = self.client.post(
            "/api/notes/",
            json={"paper_id": paper_id, "note_title": "Original", "note_content": "First draft"},
        ).json()["note"]
        upd_note = self.client.put(
            f"/api/notes/{note['id']}",
            json={"note_title": "Edited Title", "note_content": "Updated insights"},
        )
        self.assertEqual(upd_note.status_code, 200)
        self.assertEqual(upd_note.json()["note"]["note_title"], "Edited Title")
        self.assertEqual(upd_note.json()["note"]["note_content"], "Updated insights")

    def test_enriched_trends_graph_and_relationship_delete(self):
        self._auth()
        p1 = self.client.post(
            "/api/papers/",
            json={"title": "Paper One", "authors": ["Alice"], "publication_year": 2022, "journal": "NeurIPS"},
        ).json()["paper"]["id"]
        p2 = self.client.post(
            "/api/papers/",
            json={"title": "Paper Two", "authors": ["Bob"], "publication_year": 2023, "journal": "ICML"},
        ).json()["paper"]["id"]

        self.client.post(
            "/api/analyses/",
            json={
                "paper_id": p1,
                "research_title": "Paper One",
                "algorithms_models": "Transformer, LoRA",
                "dataset": "GLUE, MMLU",
                "methodology": "Low-rank adaptation",
            },
        )

        rel = self.client.post(
            "/api/relationships/",
            json={"source_paper_id": p2, "target_paper_id": p1, "relationship_type": "Extends"},
        ).json()["relationship"]

        graph = self.client.get("/api/relationships/graph").json()
        self.assertEqual(graph["node_count"], 2)
        self.assertEqual(graph["edge_count"], 1)
        self.assertTrue(any(n["node_type"] == "author" and n["label"] == "Alice" for n in graph["entity_nodes"]))
        self.assertTrue(any(n["node_type"] == "methodology" and n["label"] == "LoRA" for n in graph["entity_nodes"]))
        self.assertTrue(any(n["node_type"] == "dataset" and n["label"] == "MMLU" for n in graph["entity_nodes"]))

        trends = self.client.get("/api/trends/").json()
        self.assertEqual(trends["total_analyses"], 1)
        self.assertTrue(any(a["name"] == "LoRA" for a in trends["top_algorithms"]))
        self.assertTrue(any(d["name"] == "GLUE" for d in trends["top_datasets"]))

        del_rel = self.client.delete(f"/api/relationships/{rel['id']}")
        self.assertEqual(del_rel.status_code, 200)
        self.assertEqual(self.client.get("/api/relationships/").json()["total"], 0)

    def test_academic_discovery_and_citation_lookup(self):
        fake_oa_search = {
            "results": [
                {
                    "id": "https://openalex.org/W123",
                    "display_name": "Attention Is All You Need",
                    "publication_year": 2017,
                    "doi": "https://doi.org/10.48550/arXiv.1706.03762",
                    "cited_by_count": 100000,
                    "referenced_works": ["https://openalex.org/W111"],
                    "abstract_inverted_index": {"We": [0], "propose": [1], "the": [2], "Transformer.": [3]},
                    "authorships": [{"author": {"display_name": "Ashish Vaswani"}}],
                    "primary_location": {"source": {"display_name": "NeurIPS"}, "landing_page_url": "https://arxiv.org/abs/1706.03762"},
                    "open_access": {"oa_url": "https://arxiv.org/pdf/1706.03762"},
                    "primary_topic": {"display_name": "Deep Learning"},
                }
            ]
        }
        fake_s2_search = {
            "data": [
                {
                    "paperId": "s2-1",
                    "title": "Attention Is All You Need",
                    "year": 2017,
                    "venue": "NeurIPS",
                    "citationCount": 100000,
                    "externalIds": {"DOI": "10.48550/arXiv.1706.03762"},
                    "authors": [{"name": "Ashish Vaswani"}],
                    "abstract": "Duplicate by DOI",
                }
            ]
        }

        class FakeHttpxClient:
            def __init__(self, *args, **kwargs):
                pass
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False
            def get(self, url, params=None):
                if "api.openalex.org/works/https://doi.org/" in url:
                    return SimpleNamespace(status_code=200, json=lambda: fake_oa_search["results"][0])
                if "api.openalex.org/works" in url:
                    return SimpleNamespace(status_code=200, json=lambda: fake_oa_search)
                if "api.semanticscholar.org" in url:
                    return SimpleNamespace(status_code=200, json=lambda: fake_s2_search)
                return SimpleNamespace(status_code=404, json=lambda: {})

        with patch("academic_discovery.httpx.Client", FakeHttpxClient):
            res = self.client.get("/api/papers/discover/search?q=Transformer")
            self.assertEqual(res.status_code, 200)
            body = res.json()
            # Deduplicated across OpenAlex and Semantic Scholar by DOI
            self.assertEqual(body["total"], 1)
            self.assertEqual(body["papers"][0]["abstract"], "We propose the Transformer.")
            self.assertEqual(body["papers"][0]["doi"], "10.48550/arXiv.1706.03762")

            cit = self.client.get("/api/papers/citations/lookup?doi=10.48550/arXiv.1706.03762")
            self.assertEqual(cit.status_code, 200)
            self.assertTrue(cit.json()["found"])
            self.assertEqual(cit.json()["paper"]["citation_count"], 100000)

    def test_streaming_analysis_and_intelligence_endpoints(self):
        self._auth()
        p1 = self.client.post("/api/papers/", json={"title": "Paper A", "abstract": "Alpha"}).json()["paper"]["id"]
        p2 = self.client.post("/api/papers/", json={"title": "Paper B", "abstract": "Beta"}).json()["paper"]["id"]

        fake_analysis_json = {
            "research_title": "Streamed Paper",
            "authors": ["Ada"],
            "abstract": "Short abstract",
            "research_problem": "Latency bottleneck",
            "research_objectives": "Cut latency",
            "methodology": "Staged extraction",
            "algorithms_models": "Gemini Flash",
            "dataset": "PubMed",
            "experimental_setup": "1x GPU",
            "evaluation_metrics": "F1",
            "results_findings": "92% F1",
            "limitations": "English only",
            "future_scope": "Multilingual",
            "paper_summary": "Concise summary",
            "reproducibility_checklist": [],
        }
        fake_client = SimpleNamespace(
            models=SimpleNamespace(
                generate_content=lambda **kwargs: SimpleNamespace(text=json.dumps(fake_analysis_json))
            )
        )

        with patch("gemini_service._get_client", return_value=fake_client):
            stream_resp = self.client.post(
                "/api/analysis/stream",
                json={"paper_text": "Sample paper text for streaming verification."},
            )
            self.assertEqual(stream_resp.status_code, 200)
            self.assertIn("stage1", stream_resp.text)
            self.assertIn("complete", stream_resp.text)

        # Mock generate_json_with_gemini for intelligence endpoints
        with patch("intelligence_routes.generate_json_with_gemini") as mock_gem:
            mock_gem.return_value = {
                "similarities": "Both study NLP.",
                "differences": "Different datasets.",
                "missing_information": "Seeds not reported.",
                "key_takeaways": ["Takeaway 1"],
            }
            comp_resp = self.client.post("/api/comparisons/analyze", json={"paper_ids": [p1, p2]})
            self.assertEqual(comp_resp.status_code, 200)
            self.assertEqual(comp_resp.json()["similarities"], "Both study NLP.")

            mock_gem.return_value = {
                "underexplored_topics": [{"topic": "Low-resource", "rationale": "Sparse coverage", "supporting_papers": ["Paper A"]}],
                "methodological_limitations": [],
                "dataset_limitations": [],
                "conflicting_findings": [],
                "missing_research_areas": ["Cross-lingual eval"],
                "future_directions": [{"direction": "Benchmarking", "rationale": "Needed"}],
            }
            gap_resp = self.client.post("/api/gaps", json={})
            self.assertEqual(gap_resp.status_code, 200)
            self.assertTrue(gap_resp.json()["is_ai_generated"])

            mock_gem.return_value = {
                "title": "Review Draft",
                "extracted_findings_by_paper": [],
                "thematic_synthesis": "Synthesis text.",
                "methodological_comparison": "Comparison text.",
                "open_challenges": ["Challenge 1"],
                "conclusion": "Conclusion text.",
            }
            lit_resp = self.client.post("/api/literature-review", json={"paper_ids": [p1, p2]})
            self.assertEqual(lit_resp.status_code, 200)
            self.assertEqual(lit_resp.json()["review"]["title"], "Review Draft")

            mock_gem.return_value = {
                "answer": "Paper A focuses on Alpha.",
                "citations": [{"paper_title": "Paper A", "evidence_summary": "Abstract"}],
                "grounded": True,
            }
            chat_resp = self.client.post(
                "/api/assistant/chat",
                json={"question": "What does Paper A study?"},
            )
            self.assertEqual(chat_resp.status_code, 200)
            self.assertTrue(chat_resp.json()["grounded"])

    def test_local_endpoint_latency_under_one_second(self):
        self._auth()
        doc = pymupdf.open()
        page = doc.new_page()
        page.insert_text((72, 72), "Benchmark paper text for PyMuPDF extraction latency test.")
        pdf_bytes = doc.tobytes()
        doc.close()

        t0 = time.perf_counter()
        health_resp = self.client.get("/api/health")
        health_ms = (time.perf_counter() - t0) * 1000
        self.assertEqual(health_resp.status_code, 200)
        self.assertLess(health_ms, 1000.0)

        t1 = time.perf_counter()
        pdf_resp = self.client.post(
            "/api/pdf/upload",
            files={"file": ("bench.pdf", pdf_bytes, "application/pdf")},
        )
        pdf_ms = (time.perf_counter() - t1) * 1000
        self.assertEqual(pdf_resp.status_code, 200)
        self.assertLess(pdf_ms, 1000.0)

    def test_rate_limiter_blocks_excess_requests(self):
        from rate_limiter import rate_limiter

        self._auth()
        rate_limiter.reset()
        try:
            with patch.dict("os.environ", {"RATE_LIMIT_PDF_PER_MIN": "2"}):
                for _ in range(2):
                    resp = self.client.post(
                        "/api/pdf/upload",
                        files={"file": ("bad.txt", b"x", "text/plain")},
                    )
                    self.assertEqual(resp.status_code, 400)
                blocked = self.client.post(
                    "/api/pdf/upload",
                    files={"file": ("bad.txt", b"x", "text/plain")},
                )
                self.assertEqual(blocked.status_code, 429)
                self.assertIn("Retry-After", blocked.headers)
        finally:
            rate_limiter.reset()

    def test_all_protected_endpoints_reject_missing_and_expired_tokens(self):
        app.dependency_overrides.clear()
        protected_routes = (
            ("GET", "/api/auth/me"),
            ("PUT", "/api/auth/me"),
            ("POST", "/api/auth/logout"),
            ("POST", "/api/pdf/upload"),
            ("POST", "/api/analysis/"),
            ("POST", "/api/analysis/stream"),
            ("GET", "/api/papers/"),
            ("POST", "/api/papers/"),
            ("GET", "/api/papers/discover"),
            ("GET", "/api/papers/saved"),
            ("POST", "/api/papers/check-duplicate"),
            ("GET", "/api/papers/export/csv"),
            ("GET", "/api/analyses/"),
            ("POST", "/api/analyses/"),
            ("GET", "/api/collections/"),
            ("POST", "/api/collections/"),
            ("GET", "/api/notes/"),
            ("POST", "/api/notes/"),
            ("GET", "/api/comparisons/"),
            ("POST", "/api/comparisons/"),
            ("POST", "/api/comparisons/analyze"),
            ("GET", "/api/relationships/"),
            ("POST", "/api/relationships/"),
            ("GET", "/api/relationships/graph"),
            ("GET", "/api/trends/"),
            ("POST", "/api/gaps"),
            ("POST", "/api/literature-review"),
            ("POST", "/api/assistant/chat"),
        )
        with patch("supabase_client.create_supabase_client", return_value=self.fake_client):
            for method, path in protected_routes:
                with self.subTest(case="unauthenticated", method=method, path=path):
                    resp = self.client.request(method, path)
                    self.assertEqual(resp.status_code, 401)
                with self.subTest(case="expired_token", method=method, path=path):
                    resp = self.client.request(
                        method,
                        path,
                        headers={"Authorization": "Bearer expired-or-invalid-jwt"},
                    )
                    self.assertEqual(resp.status_code, 401)

    def test_cross_user_isolation_and_shared_paper_deletion_safety(self):
        # User 1 creates & saves a paper with DOI, note, collection, and analysis
        self._auth(self.user)
        p1 = self.client.post(
            "/api/papers/",
            json={"title": "Shared Paper", "doi": "10.1000/shared-1", "publication_year": 2024},
        ).json()["paper"]
        paper_id = p1["id"]

        col_id = self.client.post("/api/collections/", json={"collection_name": "U1 Col"}).json()["collection"]["id"]
        note_id = self.client.post("/api/notes/", json={"paper_id": paper_id, "note_title": "U1 Note", "note_content": "Secret"}).json()["note"]["id"]
        analysis_id = self.client.post("/api/analyses/", json={"paper_id": paper_id, "research_title": "Shared Paper"}).json()["analysis"]["id"]

        # User 2 saves the same DOI paper into their library
        user2 = AuthenticatedUser(
            id=self.other_user_id,
            email="other@example.com",
            full_name="Other Researcher",
            access_token=f"token-{self.other_user_id}",
        )
        self._auth(user2)
        p2 = self.client.post(
            "/api/papers/",
            json={"title": "Shared Paper", "doi": "10.1000/shared-1", "publication_year": 2024},
        ).json()["paper"]
        self.assertEqual(p2["id"], paper_id)

        # User 2 cannot access or mutate User 1's private collection, note, or analysis
        self.assertEqual(self.client.get(f"/api/collections/{col_id}/papers").status_code, 404)
        self.assertEqual(self.client.put(f"/api/collections/{col_id}", json={"collection_name": "Hacked"}).status_code, 404)
        self.assertEqual(self.client.delete(f"/api/collections/{col_id}").status_code, 404)
        self.assertEqual(self.client.put(f"/api/notes/{note_id}", json={"note_title": "Hacked"}).status_code, 404)
        self.assertEqual(self.client.delete(f"/api/notes/{note_id}").status_code, 404)
        self.assertEqual(self.client.get(f"/api/analyses/{analysis_id}").status_code, 404)
        self.assertEqual(self.client.delete(f"/api/analyses/{analysis_id}").status_code, 404)

        # User 2 also attaches collection, note, analysis, comparison, and relationship to the shared paper
        p2_extra = self.client.post(
            "/api/papers/",
            json={"title": "Second Paper U2", "publication_year": 2023},
        ).json()["paper"]
        u2_col = self.client.post("/api/collections/", json={"collection_name": "U2 Col"}).json()["collection"]["id"]
        self.client.post(f"/api/collections/{u2_col}/papers", json={"paper_id": paper_id})
        u2_note = self.client.post("/api/notes/", json={"paper_id": paper_id, "note_title": "U2 Note", "note_content": "Preserved"}).json()["note"]["id"]
        u2_analysis = self.client.post("/api/analyses/", json={"paper_id": paper_id, "research_title": "U2 Analysis"}).json()["analysis"]["id"]
        u2_comp = self.client.post("/api/comparisons/", json={"paper1_id": paper_id, "paper2_id": p2_extra["id"], "comparison_result": "ok"}).json()["comparison"]["id"]
        u2_rel = self.client.post("/api/relationships/", json={"source_paper_id": p2_extra["id"], "target_paper_id": paper_id, "relationship_type": "Cites"}).json()["relationship"]["id"]

        # User 1 deletes the paper from their library: only User 1's saved_papers link is deleted
        self._auth(self.user)
        del_resp = self.client.delete(f"/api/papers/{paper_id}")
        self.assertEqual(del_resp.status_code, 200)
        self.assertFalse(del_resp.json()["deleted_paper_record"])
        self.assertEqual(self.client.get(f"/api/papers/{paper_id}").status_code, 404)

        # Shared catalogue paper & User 1's own linked records (analysis/note/collection) are preserved
        self.assertTrue(any(p["id"] == paper_id for p in self.store["papers"]))
        self.assertEqual(self.client.get(f"/api/analyses/{analysis_id}").status_code, 200)
        self.assertEqual(self.client.get("/api/notes/").json()["total"], 1)

        # User 2's paper, collection paper, note, analysis, comparison, and relationship are all intact
        self._auth(user2)
        self.assertEqual(self.client.get(f"/api/papers/{paper_id}").status_code, 200)
        self.assertEqual(self.client.get(f"/api/collections/{u2_col}/papers").json()["total"], 1)
        self.assertEqual(self.client.get("/api/notes/").json()["total"], 1)
        self.assertEqual(self.client.get(f"/api/analyses/{u2_analysis}").status_code, 200)
        self.assertEqual(self.client.get("/api/comparisons/").json()["total"], 1)
        self.assertEqual(self.client.get("/api/relationships/").json()["total"], 1)
        self.assertEqual(self.store["notes"][-1]["id"], u2_note)
        self.assertEqual(self.store["comparisons"][0]["id"], u2_comp)
        self.assertEqual(self.store["paper_relationships"][0]["id"], u2_rel)

        # Even if User 2 ALSO removes the paper from saved_papers (last user), shared public.papers row is STILL preserved
        del_u2 = self.client.delete(f"/api/papers/{paper_id}")
        self.assertEqual(del_u2.status_code, 200)
        self.assertFalse(del_u2.json()["deleted_paper_record"])
        self.assertTrue(any(p["id"] == paper_id for p in self.store["papers"]))

    def test_full_15_step_research_workflow(self):
        # 1 & 2. Register and Login via real token verification path
        with patch("auth_routes.create_supabase_client", return_value=self.fake_client), \
             patch("supabase_client.create_supabase_client", return_value=self.fake_client):
            reg = self.client.post(
                "/api/auth/register",
                json={"full_name": "Workflow User", "email": "wf@example.com", "password": "password123"},
            )
            self.assertEqual(reg.status_code, 201)
            login = self.client.post(
                "/api/auth/login",
                json={"email": "wf@example.com", "password": "password123"},
            )
            self.assertEqual(login.status_code, 200)
            token = login.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            # Inject fake DB client for authenticated user data endpoints while keeping real auth header check
            app.dependency_overrides[get_user_client] = lambda: self.fake_client

            # 3. Discover papers
            fake_oa = {"results": [{"id": "https://openalex.org/W99", "display_name": "Discovered Paper", "publication_year": 2024, "doi": "10.1000/wf", "cited_by_count": 42, "referenced_works": [], "authorships": [{"author": {"display_name": "A. Author"}}], "primary_location": {"source": {"display_name": "ICML"}}}]}
            class FakeHttpx:
                def __init__(self, *a, **kw): pass
                def __enter__(self): return self
                def __exit__(self, *a): return False
                def get(self, url, params=None):
                    if "openalex" in url:
                        return SimpleNamespace(status_code=200, json=lambda: fake_oa)
                    return SimpleNamespace(status_code=200, json=lambda: {"data": []})

            with patch("academic_discovery.httpx.Client", FakeHttpx):
                disc = self.client.get("/api/papers/discover/search?q=Discovered", headers=headers)
                self.assertEqual(disc.status_code, 200)
                self.assertGreaterEqual(disc.json()["total"], 1)

            # 4 & 5. Upload PDF & extract text
            doc = pymupdf.open()
            page = doc.new_page()
            page.insert_text((72, 72), "Dataset is CIFAR-10 and code is at https://example.test/wf.")
            pdf_bytes = doc.tobytes()
            doc.close()
            up = self.client.post("/api/pdf/upload", files={"file": ("wf.pdf", pdf_bytes, "application/pdf")}, headers=headers)
            self.assertEqual(up.status_code, 200)
            extracted = up.json()

            # 6 & 15. Generate Gemini analysis & verify reproducibility checklist
            fake_gemini_payload = {
                "research_title": "Workflow Paper",
                "authors": ["Workflow Author"],
                "abstract": "Abstract",
                "research_problem": "Problem",
                "research_objectives": "Objectives",
                "methodology": "Method",
                "algorithms_models": "ResNet",
                "dataset": "CIFAR-10",
                "experimental_setup": "1 GPU",
                "evaluation_metrics": "Accuracy",
                "results_findings": "94%",
                "limitations": "Small scale",
                "future_scope": "Larger scale",
                "paper_summary": "Summary",
                "reproducibility_checklist": [
                    {
                        "item": "Source code availability",
                        "status": "Reported",
                        "evidence": "code is at https://example.test/wf.",
                        "page_number": 1,
                    }
                ],
            }
            fake_gemini = SimpleNamespace(models=SimpleNamespace(generate_content=lambda **kw: SimpleNamespace(text=json.dumps(fake_gemini_payload))))
            with patch("gemini_service._get_client", return_value=fake_gemini):
                an = self.client.post(
                    "/api/analysis/",
                    json={"paper_text": extracted["full_text"], "pages": extracted["pages"]},
                    headers=headers,
                )
            self.assertEqual(an.status_code, 200)
            analysis_obj = an.json()["analysis"]
            self.assertEqual(analysis_obj["reporting_completeness"]["percentage"], 100.0)

            # 7 & 8. Save papers & open My Library
            p1_id = self.client.post("/api/papers/", json={"title": "Workflow Paper", "authors": ["Workflow Author"], "publication_year": 2024}, headers=headers).json()["paper"]["id"]
            p2_id = self.client.post("/api/papers/", json={"title": "Second Paper", "authors": ["Co Author"], "publication_year": 2023}, headers=headers).json()["paper"]["id"]
            self.assertEqual(self.client.post("/api/analyses/", json={**analysis_obj, "paper_id": p1_id}, headers=headers).status_code, 201)
            self.assertEqual(self.client.get("/api/papers/", headers=headers).json()["total"], 2)

            # 9 & 10. Create collection & add notes
            col_id = self.client.post("/api/collections/", json={"collection_name": "Core"}, headers=headers).json()["collection"]["id"]
            self.assertEqual(self.client.post(f"/api/collections/{col_id}/papers", json={"paper_id": p1_id}, headers=headers).status_code, 201)
            self.assertEqual(self.client.post("/api/notes/", json={"paper_id": p1_id, "note_title": "N1", "note_content": "Observation"}, headers=headers).status_code, 201)

            # 11, 12, 13, 14. Compare papers, Assistant, Literature Review, Gap Finder
            with patch("intelligence_routes.generate_json_with_gemini") as mock_gem:
                mock_gem.return_value = {"similarities": "Both vision", "differences": "Years", "missing_information": "Seeds", "key_takeaways": ["K1"]}
                self.assertEqual(self.client.post("/api/comparisons/analyze", json={"paper_ids": [p1_id, p2_id]}, headers=headers).status_code, 200)
                mock_gem.return_value = {"answer": "Uses CIFAR-10.", "citations": [{"paper_title": "Workflow Paper", "evidence_summary": "Dataset"}], "grounded": True}
                self.assertEqual(self.client.post("/api/assistant/chat", json={"question": "Which dataset?"}, headers=headers).status_code, 200)
                mock_gem.return_value = {"title": "Lit Review", "extracted_findings_by_paper": [], "thematic_synthesis": "S", "methodological_comparison": "M", "open_challenges": [], "conclusion": "C"}
                self.assertEqual(self.client.post("/api/literature-review", json={"paper_ids": [p1_id, p2_id]}, headers=headers).status_code, 200)
                mock_gem.return_value = {"underexplored_topics": [], "methodological_limitations": [], "dataset_limitations": [], "conflicting_findings": [], "missing_research_areas": ["Ablations"], "future_directions": []}
                self.assertEqual(self.client.post("/api/gaps", json={}, headers=headers).status_code, 200)
