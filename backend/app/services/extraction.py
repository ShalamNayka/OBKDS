"""Step 1 of the pipeline: turn files into plain text.

- PDF  -> PyMuPDF (`fitz`) reads the text layer of every page.
- DOCX -> python-docx reads paragraphs and table cells.
- TXT  -> decoded as UTF-8 (falling back to Latin-1).
- HTML -> BeautifulSoup strips tags/scripts (used by the web URL integration).
"""
import io
import re

SUPPORTED_EXTENSIONS = {"pdf", "docx", "txt"}


class ExtractionError(Exception):
    pass


def extract_pdf(data: bytes) -> str:
    import fitz  # PyMuPDF

    try:
        with fitz.open(stream=data, filetype="pdf") as pdf:
            pages = [page.get_text("text") for page in pdf]
    except Exception as exc:  # noqa: BLE001 - any parsing failure is a user error
        raise ExtractionError(f"Could not read PDF: {exc}") from exc
    return "\n".join(pages)


def extract_docx(data: bytes) -> str:
    from docx import Document as DocxDocument

    try:
        doc = DocxDocument(io.BytesIO(data))
    except Exception as exc:  # noqa: BLE001
        raise ExtractionError(f"Could not read DOCX: {exc}") from exc
    parts = [p.text for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            cells = [c.text.strip() for c in row.cells if c.text.strip()]
            if cells:
                parts.append(" | ".join(cells) + ".")
    return "\n".join(parts)


def extract_txt(data: bytes) -> str:
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("latin-1")


def extract_html(html: str) -> tuple[str, str | None]:
    """Return (text, page_title) from an HTML page."""
    from bs4 import BeautifulSoup

    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header", "noscript", "svg"]):
        tag.decompose()
    title = soup.title.get_text(strip=True) if soup.title else None
    blocks = [el.get_text(" ", strip=True) for el in soup.find_all(["h1", "h2", "h3", "p", "li", "td"])]
    text = "\n".join(b for b in blocks if b)
    if not text.strip():
        text = soup.get_text("\n", strip=True)
    return text, title


def extract_text(data: bytes, extension: str) -> str:
    ext = extension.lower().lstrip(".")
    if ext == "pdf":
        text = extract_pdf(data)
    elif ext == "docx":
        text = extract_docx(data)
    elif ext == "txt":
        text = extract_txt(data)
    else:
        raise ExtractionError(f"Unsupported file type: .{ext}. Allowed: PDF, DOCX, TXT")
    text = normalize_whitespace(text)
    if len(text) < 10:
        raise ExtractionError(
            "No readable text found. If this is a scanned PDF, it needs OCR (optional extension)."
        )
    return text


def normalize_whitespace(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace(" ", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()
