"""Stable v2 posting keys shared by the importer and migration 0011."""

import hashlib
import json


def role_key(url_key: str, company: str, title: str) -> str:
    fields = [url_key, *(" ".join(v.casefold().split()) for v in (company, title))]
    return hashlib.sha256(json.dumps(fields, ensure_ascii=True).encode()).hexdigest()
