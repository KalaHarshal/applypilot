"""Bounded child process for text PDFs. Never writes the uploaded document."""

import json
import re
import sys
from io import BytesIO


def read_pdf():
    if sys.platform.startswith("linux"):
        import resource

        resource.setrlimit(resource.RLIMIT_AS, (384 * 1024**2, 384 * 1024**2))
    from pypdf import PdfReader

    doc = PdfReader(BytesIO(sys.stdin.buffer.read()))
    if doc.is_encrypted or len(doc.pages) > 12:
        raise ValueError
    pages = []
    for page in doc.pages:
        plain = page.extract_text() or ""
        # Restore right-hand locations and dates only for lines whose text
        # matches exactly. Keep the normal extractor for names and bullets.
        columns = {}
        if len(plain) < 15000:
            try:
                layout = page.extract_text(
                    extraction_mode="layout", layout_mode_space_vertically=False
                )
                for row in layout.splitlines():
                    pair = re.split(r"\s{5,}", row.strip())
                    if len(pair) == 2:
                        columns[" ".join(pair)] = " | ".join(pair)
            except (ValueError, IndexError, KeyError, TypeError, ZeroDivisionError):
                pass
        pages.append(
            "\n".join(columns.get(row.strip(), row) for row in plain.splitlines())
        )
    return {
        "text": "\n".join(pages)[:65000],
        "pages": [len(p.strip()) for p in pages],
        "truncated": sum(map(len, pages)) + len(pages) - 1 > 65000,
    }


if __name__ == "__main__":
    sys.stdout.buffer.write(json.dumps(read_pdf()).encode("utf-8", errors="replace"))
