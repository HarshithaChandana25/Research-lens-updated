import os
import unittest
from unittest.mock import patch

import pymupdf
from fastapi.testclient import TestClient

from gemini_service import (
    GeminiAnalysisError,
    GeminiAuthenticationError,
    GeminiJSONError,
    GeminiUnavailableError,
)
from main import app


class ApiRouteTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_existing_health_and_root_routes_remain_available(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        health = self.client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "healthy")

    def test_pdf_upload_returns_text_and_page_numbers(self):
        document = pymupdf.open()
        page = document.new_page()
        page.insert_text((72, 72), "Research paper text")
        document.set_metadata({
            "title": "Test metadata title",
            "author": "Test author",
            "subject": "Test subject",
        })
        pdf_bytes = document.tobytes()
        document.close()

        response = self.client.post(
            "/api/pdf/upload",
            files={"file": ("paper.pdf", pdf_bytes, "application/pdf")},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["full_text"], "Research paper text")
        self.assertEqual(response.json()["pages"][0]["page_number"], 1)
        self.assertEqual(
            response.json()["metadata"]["title"],
            "Test metadata title",
        )

    def test_pdf_rejects_non_pdf_extension(self):
        response = self.client.post(
            "/api/pdf/upload",
            files={"file": ("paper.txt", b"not a pdf", "text/plain")},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "Only PDF files are allowed.")

    def test_analysis_rejects_blank_paper_text(self):
        response = self.client.post(
            "/api/analysis/",
            json={"paper_text": "   "},
        )

        self.assertEqual(response.status_code, 400)

    def test_analysis_route_keeps_success_envelope_and_accepts_optional_pages(self):
        expected = {"research_title": "A test paper"}
        with patch("analysis_routes.analyze_research_paper", return_value=expected):
            response = self.client.post(
                "/api/analysis/",
                json={
                    "paper_text": "A test paper",
                    "pages": [{"page_number": 1, "text": "A test paper"}],
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["analysis"], expected)

    def test_analysis_provider_errors_do_not_reach_api_response(self):
        with patch(
            "analysis_routes.analyze_research_paper",
            side_effect=GeminiAnalysisError("provider detail must stay private"),
        ):
            response = self.client.post(
                "/api/analysis/",
                json={"paper_text": "A test paper"},
            )

        self.assertEqual(response.status_code, 502)
        self.assertEqual(
            response.json()["detail"],
            "AI analysis failed. Please try again later.",
        )
        self.assertNotIn("provider detail", response.text)

    def test_analysis_route_reports_sanitized_provider_unavailability(self):
        error = GeminiUnavailableError(
            "Gemini is temporarily unavailable after 3 attempts. "
            "Please try again later."
        )
        with patch(
            "analysis_routes.analyze_research_paper",
            side_effect=error,
        ):
            response = self.client.post(
                "/api/analysis/",
                json={"paper_text": "A test paper"},
            )

        self.assertEqual(response.status_code, 502)
        self.assertEqual(
            response.json()["detail"],
            "Gemini is temporarily unavailable after 3 attempts. "
            "Please try again later.",
        )

    def test_analysis_route_returns_safe_authentication_diagnostic(self):
        with patch(
            "analysis_routes.analyze_research_paper",
            side_effect=GeminiAuthenticationError(
                "Gemini authentication failed (HTTP 401). Verify API-key validity and access."
            ),
        ):
            response = self.client.post(
                "/api/analysis/",
                json={"paper_text": "A test paper"},
            )

        self.assertEqual(response.status_code, 502)
        self.assertIn("authentication failed (HTTP 401)", response.json()["detail"])

    def test_analysis_route_returns_safe_json_diagnostic(self):
        with patch(
            "analysis_routes.analyze_research_paper",
            side_effect=GeminiJSONError(
                "Gemini returned malformed JSON. Please retry the analysis."
            ),
        ):
            response = self.client.post(
                "/api/analysis/",
                json={"paper_text": "A test paper"},
            )

        self.assertEqual(response.status_code, 502)
        self.assertIn("malformed JSON", response.json()["detail"])

    def test_empty_pdf_is_rejected(self):
        response = self.client.post(
            "/api/pdf/upload",
            files={"file": ("paper.pdf", b"", "application/pdf")},
        )

        self.assertEqual(response.status_code, 400)

    def test_unreadable_pdf_is_rejected(self):
        response = self.client.post(
            "/api/pdf/upload",
            files={
                "file": (
                    "paper.pdf",
                    b"%PDF-1.7\nnot a valid PDF document",
                    "application/pdf",
                )
            },
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "Unable to read this PDF file.")

    def test_pdf_without_extractable_text_is_rejected(self):
        document = pymupdf.open()
        document.new_page()
        pdf_bytes = document.tobytes()
        document.close()

        response = self.client.post(
            "/api/pdf/upload",
            files={"file": ("paper.pdf", pdf_bytes, "application/pdf")},
        )

        self.assertEqual(response.status_code, 422)
        self.assertIn("OCR is not supported", response.json()["detail"])

    def test_pdf_rejects_invalid_signature_bytes(self):
        response = self.client.post(
            "/api/pdf/upload",
            files={"file": ("fake.pdf", b"not a real pdf", "application/pdf")},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "Invalid PDF file.")

    def test_pdf_rejects_encrypted_pdf(self):
        document = pymupdf.open()
        page = document.new_page()
        page.insert_text((72, 72), "Protected text")
        pdf_bytes = document.tobytes(
            encryption=pymupdf.PDF_ENCRYPT_AES_256,
            owner_pw="owner-secret",
            user_pw="user-secret",
        )
        document.close()

        response = self.client.post(
            "/api/pdf/upload",
            files={"file": ("encrypted.pdf", pdf_bytes, "application/pdf")},
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["detail"], "Encrypted PDFs are not supported.")

    def test_pdf_rejects_oversized_file(self):
        with patch("pdf_routes.MAX_PDF_BYTES", 32):
            response = self.client.post(
                "/api/pdf/upload",
                files={"file": ("big.pdf", b"%PDF-1.7\n" + b"x" * 64, "application/pdf")},
            )

        self.assertEqual(response.status_code, 413)

    def test_pdf_multi_page_preserves_page_numbers_and_metadata(self):
        document = pymupdf.open()
        p1 = document.new_page()
        p1.insert_text((72, 72), "Page one text")
        p2 = document.new_page()
        p2.insert_text((72, 72), "Page two text")
        document.set_metadata({"title": "Multi-page Paper", "author": "Dr. Researcher"})
        pdf_bytes = document.tobytes()
        document.close()

        response = self.client.post(
            "/api/pdf/upload",
            files={"file": ("multi.pdf", pdf_bytes, "application/pdf")},
        )

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["total_pages"], 2)
        self.assertEqual(payload["pages"][0], {"page_number": 1, "text": "Page one text"})
        self.assertEqual(payload["pages"][1], {"page_number": 2, "text": "Page two text"})
        self.assertEqual(payload["metadata"]["title"], "Multi-page Paper")

    def test_analysis_missing_api_key_returns_503(self):
        env_without_key = {k: v for k, v in os.environ.items() if k != "GEMINI_API_KEY"}
        with patch.dict(os.environ, env_without_key, clear=True):
            response = self.client.post(
                "/api/analysis/",
                json={"paper_text": "Sample paper text."},
            )

        self.assertEqual(response.status_code, 503)
        self.assertIn("GEMINI_API_KEY", response.json()["detail"])

    def test_cors_preflight_succeeds_for_auth_routes_and_local_vite_origins(self):
        for origin in (
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:5174",
            "http://127.0.0.1:4173",
        ):
            for path in ("/api/auth/register", "/api/auth/login"):
                with self.subTest(origin=origin, path=path):
                    response = self.client.options(
                        path,
                        headers={
                            "Origin": origin,
                            "Access-Control-Request-Method": "POST",
                            "Access-Control-Request-Headers": "authorization,content-type",
                        },
                    )
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(response.headers.get("access-control-allow-origin"), origin)
                    self.assertEqual(response.headers.get("access-control-allow-credentials"), "true")
                    allow_headers = (response.headers.get("access-control-allow-headers") or "").lower()
                    self.assertIn("authorization", allow_headers)
                    self.assertIn("content-type", allow_headers)

    def test_cors_preflight_rejects_untrusted_external_origin(self):
        response = self.client.options(
            "/api/auth/login",
            headers={
                "Origin": "https://untrusted.example.com",
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        )
        self.assertEqual(response.status_code, 400)


if __name__ == "__main__":
    unittest.main()
