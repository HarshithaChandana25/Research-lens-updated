import json
import time
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import pymupdf
from fastapi.testclient import TestClient

from gemini_service import GeminiAuthenticationError, analyze_research_paper_stream
from instant_preview import NOT_IDENTIFIED, PRELIMINARY_LABEL, build_instant_preview
from main import app
from supabase_client import AuthenticatedUser, get_current_user


class InstantPreviewTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id="00000000-0000-0000-0000-000000000099",
            email="preview@example.com",
            full_name="Preview Tester",
            access_token="preview-token",
        )

    def tearDown(self):
        app.dependency_overrides.clear()

    def test_empty_text_returns_safe_not_identified_defaults(self):
        preview = build_instant_preview("   \n\t ")
        self.assertEqual(preview["label"], PRELIMINARY_LABEL)
        self.assertFalse(preview["is_verified"])
        self.assertEqual(preview["research_title"], NOT_IDENTIFIED)
        self.assertEqual(preview["authors"], [])
        self.assertEqual(preview["abstract"], NOT_IDENTIFIED)
        self.assertEqual(preview["research_problem"], NOT_IDENTIFIED)
        self.assertEqual(preview["research_objectives"], NOT_IDENTIFIED)
        self.assertEqual(preview["methodology"], NOT_IDENTIFIED)
        self.assertEqual(preview["results_findings"], NOT_IDENTIFIED)

    def test_empty_pdf_and_blank_stream_are_rejected(self):
        doc = pymupdf.open()
        doc.new_page()
        empty_pdf = doc.tobytes()
        doc.close()

        pdf_resp = self.client.post(
            "/api/pdf/upload",
            files={"file": ("blank.pdf", empty_pdf, "application/pdf")},
        )
        self.assertEqual(pdf_resp.status_code, 422)

        stream_resp = self.client.post(
            "/api/analysis/stream",
            json={"paper_text": "   "},
        )
        self.assertEqual(stream_resp.status_code, 200)
        self.assertIn('"type": "error"', stream_resp.text)
        self.assertIn('"status_code": 400', stream_resp.text)
        self.assertIn("No research paper text was provided.", stream_resp.text)

    def test_missing_abstract_and_missing_authors_are_not_fabricated(self):
        text = (
            "Efficient Retrieval Pipelines for Domain Corpora\n\n"
            "1. Introduction\n"
            "Dense retrievers suffer from high memory bottlenecks on long documents. "
            "We propose a sparse quantized index to reduce latency. "
            "Our framework achieves 91.4% recall on benchmark queries."
        )
        preview = build_instant_preview(text, [{"page_number": 1, "text": text}])
        self.assertEqual(preview["label"], PRELIMINARY_LABEL)
        self.assertEqual(preview["research_title"], "Efficient Retrieval Pipelines for Domain Corpora")
        self.assertEqual(preview["authors"], [])
        self.assertEqual(preview["abstract"], NOT_IDENTIFIED)
        self.assertIn("bottlenecks", preview["research_problem"])
        self.assertIn("We propose", preview["research_objectives"])
        self.assertIn("achieves 91.4%", preview["results_findings"])

    def test_incomplete_text_handles_missing_sections_honestly(self):
        text = "Short note about sensor calibration."
        preview = build_instant_preview(text)
        self.assertEqual(preview["abstract"], NOT_IDENTIFIED)
        self.assertEqual(preview["authors"], [])
        self.assertEqual(preview["research_problem"], NOT_IDENTIFIED)
        self.assertEqual(preview["research_objectives"], NOT_IDENTIFIED)
        self.assertEqual(preview["methodology"], NOT_IDENTIFIED)
        self.assertEqual(preview["results_findings"], NOT_IDENTIFIED)

    def test_instant_preview_emitted_before_gemini_is_called(self):
        sample_text = (
            "Structured Evidence Extraction in Academic PDFs\n"
            "Alice Researcher, Bob Scientist\n"
            "Abstract\n"
            "Manual literature review faces scalability bottlenecks across growing corpora. "
            "We propose a two-stage transformer pipeline for citation verification. "
            "Experimental results demonstrate a 14.2% F1 improvement over baselines.\n"
            "1. Introduction\n"
            "Details follow."
        )

        call_order = []

        def fake_get_client():
            call_order.append("gemini_get_client")
            raise GeminiAuthenticationError("Simulated auth failure after preview")

        events = []
        with patch("gemini_service._get_client", side_effect=fake_get_client):
            gen = analyze_research_paper_stream(sample_text, [{"page_number": 1, "text": sample_text}])
            first_event = next(gen)
            events.append(first_event)
            call_order.append("received_instant_preview")
            with self.assertRaises(GeminiAuthenticationError):
                next(gen)

        self.assertEqual(first_event["type"], "instant_preview")
        self.assertEqual(call_order[0], "received_instant_preview")
        self.assertEqual(call_order[1], "gemini_get_client")
        self.assertEqual(first_event["preview"]["label"], PRELIMINARY_LABEL)
        self.assertEqual(first_event["preview"]["research_title"], "Structured Evidence Extraction in Academic PDFs")
        self.assertEqual(first_event["preview"]["authors"], ["Alice Researcher", "Bob Scientist"])
        self.assertIn("scalability bottlenecks", first_event["preview"]["abstract"])

    def test_sse_stream_sequence_and_pdf_upload_preview_compatibility(self):
        doc = pymupdf.open()
        page = doc.new_page()
        page.insert_text(
            (72, 72),
            "Neural Graph Indexing\nJane Doe\nAbstract\nGraphs face scaling challenges. We propose a fast index.",
        )
        pdf_bytes = doc.tobytes()
        doc.close()

        upload_resp = self.client.post(
            "/api/pdf/upload",
            files={"file": ("neural.pdf", pdf_bytes, "application/pdf")},
        )
        self.assertEqual(upload_resp.status_code, 200)
        upload_json = upload_resp.json()
        self.assertIn("instant_preview", upload_json)
        self.assertEqual(upload_json["instant_preview"]["label"], PRELIMINARY_LABEL)
        self.assertLess(upload_json["instant_preview"]["preview_duration_ms"], 2000.0)

        fake_analysis_json = {
            "research_title": "Neural Graph Indexing",
            "authors": ["Jane Doe"],
            "abstract": "Graphs face scaling challenges. We propose a fast index.",
            "research_problem": "Scaling challenges.",
            "research_objectives": "Build a fast index.",
            "methodology": "Neural graph indexing.",
            "algorithms_models": "GNN",
            "dataset": "Cora",
            "experimental_setup": "1 GPU",
            "evaluation_metrics": "Accuracy",
            "results_findings": "95%",
            "limitations": "Static graphs",
            "future_scope": "Dynamic graphs",
            "paper_summary": "Fast neural graph indexing.",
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
                json={"paper_text": upload_json["full_text"], "pages": upload_json["pages"]},
            )

        self.assertEqual(stream_resp.status_code, 200)
        frames = [
            json.loads(block.replace("data: ", "", 1))
            for block in stream_resp.text.strip().split("\n\n")
            if block.startswith("data: ")
        ]
        event_types = [f["type"] for f in frames]
        self.assertEqual(event_types[0], "instant_preview")
        self.assertIn("progress", event_types)
        self.assertIn("stage1", event_types)
        self.assertEqual(event_types[-1], "complete")
        self.assertEqual(frames[0]["preview"]["label"], PRELIMINARY_LABEL)

    def test_instant_preview_timing_well_under_two_seconds(self):
        large_text = (
            "Scalable Reproducibility Auditing for Scientific Manuscripts\n"
            "Ada Lovelace, Alan Turing\n"
            "Abstract\n"
            "Reproducibility auditing faces manual verification bottlenecks. "
            "We propose a deterministic heuristic and LLM verification pipeline. "
            "Our experiments demonstrate 98.2% precision across 500 papers.\n"
            "1. Introduction\n"
            + ("Empirical methodology and benchmark dataset evaluation detail. " * 2500)
        )
        t0 = time.perf_counter()
        preview = build_instant_preview(large_text)
        elapsed_ms = (time.perf_counter() - t0) * 1000
        self.assertLess(elapsed_ms, 2000.0)
        self.assertLess(preview["preview_duration_ms"], 2000.0)
