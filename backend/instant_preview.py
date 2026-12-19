import re
import time
from typing import Any

PRELIMINARY_LABEL = "Preliminary local preview – not yet AI verified."
NOT_IDENTIFIED = "Not identified yet"

# Bound scanned text so even multi-megabyte manuscripts complete in milliseconds
_MAX_SCAN_CHARS = 60_000
_MAX_BODY_SENTENCE_SCAN = 45_000

_HEADER_SKIP_RE = re.compile(
    r"^(arxiv:\S+|preprint|proceedings of|published as|copyright|©|http[s]?://|doi:\s*|page \d+|\d+)$",
    re.IGNORECASE,
)
_EMAIL_OR_AFFIL_RE = re.compile(
    r"(@|university|institute|department|school of|faculty|laboratory|lab\b|college|inc\.|corp\.|google|microsoft|meta|stanford|mit\b|berkeley)",
    re.IGNORECASE,
)
_ABSTRACT_HEADING_RE = re.compile(
    r"(?:^|\n)\s*(?:\d+[\.\)]\s*)?abstract\s*[:.\-—]?\s*(?:\n|\s+)",
    re.IGNORECASE,
)
_NEXT_SECTION_RE = re.compile(
    r"(?:^|\n)\s*(?:(?:\d+(?:\.\d+)*|[IVX]+)[\.\)]\s*)?(?:introduction|keywords?|index\s+terms|background|related\s+work|method(?:ology|s)?|approach|experimental\s+setup|experiments?|results?|conclusion|references)\b",
    re.IGNORECASE,
)
_SECTION_BLOCK_PATTERNS = {
    "methodology": re.compile(
        r"(?:^|\n)\s*(?:(?:\d+(?:\.\d+)*|[IVX]+)[\.\)]\s*)?(?:methodology|methods?|proposed\s+(?:method|approach|framework|system|model)|approach|architecture|materials\s+and\s+methods)\s*[:.\-]?\s*\n",
        re.IGNORECASE,
    ),
    "results": re.compile(
        r"(?:^|\n)\s*(?:(?:\d+(?:\.\d+)*|[IVX]+)[\.\)]\s*)?(?:results?(?:\s+and\s+discussion)?|experimental\s+results|evaluation|findings|conclusion(?:s)?)\s*[:.\-]?\s*\n",
        re.IGNORECASE,
    ),
}

_PROBLEM_CUES = (
    "problem", "challenge", "limitation", "limitations", "gap", "bottleneck",
    "however", "despite", "lack of", "difficult", "remains unclear", "struggle",
    "fail to", "fails to", "unaddressed", "open issue",
)
_OBJECTIVE_CUES = (
    "we propose", "we present", "we introduce", "this paper", "this study",
    "our goal", "objective", "aim to", "aims to", "we investigate",
    "we design", "we develop", "to address this", "in this work",
)
_METHOD_CUES = (
    "methodology", "method", "architecture", "framework", "pipeline",
    "algorithm", "model", "neural", "transformer", "training", "dataset",
    "benchmark", "protocol", "cross-validation", "baseline", "hyperparameter",
    "evaluate", "implemented", "extracted",
)
_RESULT_CUES = (
    "achieve", "achieves", "achieved", "outperform", "outperforms", "results show",
    "we find", "findings", "demonstrate", "demonstrates", "accuracy", "f1",
    "precision", "recall", "auc", "bleu", "rouge", "significant", "improves",
    "improvement", "%",
)


def _clean_line(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _split_sentences(text: str) -> list[str]:
    normalized = re.sub(r"\s+", " ", text).strip()
    if not normalized:
        return []
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", normalized)
    return [p.strip() for p in parts if len(p.strip()) >= 20]


def _pick_matching_sentences(
    sentences: list[str],
    cues: tuple[str, ...],
    *,
    max_sentences: int = 2,
) -> str:
    scored: list[tuple[int, int, str]] = []
    for idx, sent in enumerate(sentences):
        lower = sent.casefold()
        hits = sum(1 for cue in cues if cue in lower)
        if hits > 0:
            scored.append((hits, -idx, sent))
    if not scored:
        return NOT_IDENTIFIED
    scored.sort(reverse=True)
    chosen = [item[2] for item in scored[:max_sentences]]
    joined = " ".join(chosen)
    if len(joined) > 600:
        joined = joined[:597].rstrip() + "..."
    return joined


def _extract_title(lines: list[str], metadata: dict[str, Any] | None) -> str:
    if isinstance(metadata, dict):
        meta_title = metadata.get("title")
        if isinstance(meta_title, str):
            cleaned = _clean_line(meta_title)
            if (
                len(cleaned) >= 4
                and not cleaned.lower().endswith(".pdf")
                and cleaned.lower() not in {"untitled", "document", "microsoft word"}
            ):
                return cleaned

    for line in lines[:18]:
        cleaned = _clean_line(line)
        if len(cleaned) < 8 or len(cleaned) > 220:
            continue
        if _HEADER_SKIP_RE.match(cleaned):
            continue
        if re.match(r"^(abstract|introduction|keywords?)\b", cleaned, re.IGNORECASE):
            break
        if "@" in cleaned:
            continue
        return cleaned

    return NOT_IDENTIFIED


def _extract_authors(
    lines: list[str],
    title: str,
    metadata: dict[str, Any] | None,
) -> list[str]:
    if isinstance(metadata, dict):
        meta_author = metadata.get("author")
        if isinstance(meta_author, str) and meta_author.strip():
            parts = [
                _clean_line(p)
                for p in re.split(r"[,;]+|\band\b", meta_author)
                if _clean_line(p)
            ]
            if parts:
                return parts[:12]

    title_idx = -1
    if title != NOT_IDENTIFIED:
        for i, line in enumerate(lines[:20]):
            if _clean_line(line) == title:
                title_idx = i
                break

    candidate_lines = lines[title_idx + 1 : title_idx + 10] if title_idx >= 0 else lines[1:8]
    authors: list[str] = []
    for line in candidate_lines:
        cleaned = _clean_line(line)
        if not cleaned:
            continue
        if re.match(r"^(abstract|1\.?\s*introduction|keywords?)\b", cleaned, re.IGNORECASE):
            break
        if _HEADER_SKIP_RE.match(cleaned) or _EMAIL_OR_AFFIL_RE.search(cleaned):
            continue
        if len(cleaned) > 120:
            continue
        # Strip footnote markers like *, 1, † attached to names
        stripped = re.sub(r"[\*\u2020\u2021\d]+", "", cleaned).strip(" ,;")
        tokens = [t.strip() for t in re.split(r",|;|\band\b", stripped) if t.strip()]
        for tok in tokens:
            words = tok.split()
            if 2 <= len(words) <= 4 and all(w[0].isalpha() for w in words):
                if tok not in authors:
                    authors.append(tok)
        if len(authors) >= 12:
            break

    return authors[:12]


def _extract_abstract(head_text: str) -> str:
    match = _ABSTRACT_HEADING_RE.search(head_text)
    if not match:
        return NOT_IDENTIFIED
    after = head_text[match.end() :]
    next_sec = _NEXT_SECTION_RE.search(after)
    raw = after[: next_sec.start()] if next_sec else after[:2000]
    cleaned = _clean_line(raw)
    if len(cleaned) < 25:
        return NOT_IDENTIFIED
    if len(cleaned) > 1500:
        cleaned = cleaned[:1497].rstrip() + "..."
    return cleaned


def _extract_section_snippet(text: str, pattern: re.Pattern[str]) -> str | None:
    match = pattern.search(text)
    if not match:
        return None
    after = text[match.end() :]
    next_sec = _NEXT_SECTION_RE.search(after)
    raw = after[: next_sec.start()] if next_sec else after[:1600]
    cleaned = _clean_line(raw)
    if len(cleaned) < 30:
        return None
    return cleaned[:600] + ("..." if len(cleaned) > 600 else "")


def build_instant_preview(
    paper_text: str,
    pages: list[dict[str, Any]] | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Generate a fast, deterministic preliminary paper preview from extracted PDF text without calling Gemini."""
    started_at = time.perf_counter()

    if not isinstance(paper_text, str) or not paper_text.strip():
        elapsed_ms = round((time.perf_counter() - started_at) * 1000, 2)
        return {
            "label": PRELIMINARY_LABEL,
            "is_verified": False,
            "research_title": NOT_IDENTIFIED,
            "authors": [],
            "abstract": NOT_IDENTIFIED,
            "research_problem": NOT_IDENTIFIED,
            "research_objectives": NOT_IDENTIFIED,
            "methodology": NOT_IDENTIFIED,
            "results_findings": NOT_IDENTIFIED,
            "preview_duration_ms": elapsed_ms,
        }

    head_source = (
        pages[0]["text"]
        if pages and isinstance(pages[0], dict) and isinstance(pages[0].get("text"), str) and pages[0]["text"].strip()
        else paper_text[:6000]
    )
    head_lines = [line for line in head_source.splitlines() if line.strip()]

    scan_text = paper_text[:_MAX_SCAN_CHARS]
    title = _extract_title(head_lines, metadata)
    authors = _extract_authors(head_lines, title, metadata)
    abstract = _extract_abstract(scan_text[:12_000])

    sentence_source = scan_text[:_MAX_BODY_SENTENCE_SCAN]
    sentences = _split_sentences(sentence_source)
    abstract_sentences = _split_sentences(abstract) if abstract != NOT_IDENTIFIED else []
    priority_sentences = abstract_sentences + sentences

    research_problem = _pick_matching_sentences(priority_sentences, _PROBLEM_CUES)
    research_objectives = _pick_matching_sentences(priority_sentences, _OBJECTIVE_CUES)

    methodology_section = _extract_section_snippet(scan_text, _SECTION_BLOCK_PATTERNS["methodology"])
    methodology = (
        methodology_section
        if methodology_section
        else _pick_matching_sentences(sentences, _METHOD_CUES)
    )

    results_section = _extract_section_snippet(scan_text, _SECTION_BLOCK_PATTERNS["results"])
    results_findings = (
        results_section
        if results_section
        else _pick_matching_sentences(sentences, _RESULT_CUES)
    )

    elapsed_ms = round((time.perf_counter() - started_at) * 1000, 2)
    return {
        "label": PRELIMINARY_LABEL,
        "is_verified": False,
        "research_title": title,
        "authors": authors,
        "abstract": abstract,
        "research_problem": research_problem,
        "research_objectives": research_objectives,
        "methodology": methodology,
        "results_findings": results_findings,
        "preview_duration_ms": elapsed_ms,
    }
