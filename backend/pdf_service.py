import logging

import pymupdf
from fastapi import HTTPException

logger = logging.getLogger(__name__)


def extract_pdf_content(file_bytes: bytes):
    if not file_bytes:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty.",
        )

    if not file_bytes.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF file.",
        )

    try:
        with pymupdf.open(stream=file_bytes, filetype="pdf") as document:
            if document.is_encrypted or getattr(document, "needs_pass", False):
                raise HTTPException(
                    status_code=400,
                    detail="Encrypted PDFs are not supported.",
                )

            total_pages = len(document)
            if total_pages == 0:
                raise HTTPException(
                    status_code=400,
                    detail="Unable to read this PDF file.",
                )

            page_contents = []
            for page_number, page in enumerate(document, start=1):
                page_contents.append({
                    "page_number": page_number,
                    "text": page.get_text("text").strip(),
                })

            metadata = document.metadata or {}

        full_text = "\n".join(page["text"] for page in page_contents)
        if not full_text.strip():
            raise HTTPException(
                status_code=422,
                detail=(
                    "No extractable text found. The PDF may be scanned or "
                    "image-based (OCR is not supported)."
                ),
            )

        return {
            "total_pages": total_pages,
            "metadata": {
                "title": metadata.get("title"),
                "author": metadata.get("author"),
                "subject": metadata.get("subject"),
            },
            "full_text": full_text,
            "pages": page_contents,
        }

    except HTTPException:
        raise
    except Exception as error:
        logger.warning(
            "PDF extraction failed",
            extra={
                "event": "pdf_extraction_failed",
                "error_category": type(error).__name__,
            },
        )
        raise HTTPException(
            status_code=400,
            detail="Unable to read this PDF file.",
        ) from None
