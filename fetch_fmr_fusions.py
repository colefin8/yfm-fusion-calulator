#!/usr/bin/env python3
"""
Fetch the full list of in-game Fusion combinations for Yu-Gi-Oh! Forbidden
Memories (PSX) from Yugipedia and dump them to a single JSON file.

For each fusion result, this records the groups of materials that can be
combined to produce it: any card from a group's "material_1" list fused
with any card from that same group's "material_2" list yields the result.
A result can have multiple such groups (alternate material pairs).

Follows the etiquette described at https://yugipedia.com/wiki/Yugipedia:API :
  - Sets a descriptive User-Agent with contact info.
  - Limits requests to 1/second (see RATE_LIMIT_SECONDS).
  - Bundles multiple page titles into a single request with '|'.
  - Caches every raw API response to disk so re-running the script does not
    re-request resources that were already fetched.

Usage:
    pip install requests
    python fetch_fmr_fusions.py [-o OUTPUT.json] [--contact "you@example.com"]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
from pathlib import Path
from typing import Any

import requests

API_URL = "https://yugipedia.com/api.php"
RATE_LIMIT_SECONDS = 1.0  # site etiquette: no more than 1 request/second
CACHE_DIR = Path(__file__).parent / ".fmr_api_cache"

FUSION_LIST_PAGES = [
    "List of Yu-Gi-Oh! Forbidden Memories Fusions (001–200)",
    "List of Yu-Gi-Oh! Forbidden Memories Fusions (201–400)",
    "List of Yu-Gi-Oh! Forbidden Memories Fusions (401–600)",
    "List of Yu-Gi-Oh! Forbidden Memories Fusions (601–722)",
]

TEMPLATE_NAME = "DM Fusion Material"

MATERIAL_LINE_RE = re.compile(
    r'^\*\s*#(\d+):\s*"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]"\s*$'
)
GROUP_FIELD_RE = re.compile(r"^f(\d+)_m([12])$")
HEADING_RE = re.compile(r'^==\s*(\d+):\s*"(.*)"\s*==\s*$', re.MULTILINE)


class RateLimiter:
    """Guarantees at least RATE_LIMIT_SECONDS between successive calls."""

    def __init__(self, min_interval: float):
        self.min_interval = min_interval
        self._last_call: float | None = None

    def wait(self) -> None:
        if self._last_call is not None:
            elapsed = time.monotonic() - self._last_call
            remaining = self.min_interval - elapsed
            if remaining > 0:
                time.sleep(remaining)
        self._last_call = time.monotonic()


class YugipediaClient:
    def __init__(self, contact: str, cache_dir: Path = CACHE_DIR):
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": (
                    "FMR-FusionDataFetcher/1.0 "
                    f"(personal script fetching Forbidden Memories fusion data; {contact})"
                )
            }
        )
        self.limiter = RateLimiter(RATE_LIMIT_SECONDS)
        self.cache_dir = cache_dir
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    def _cache_path(self, params: dict[str, Any]) -> Path:
        key = json.dumps(params, sort_keys=True)
        digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
        return self.cache_dir / f"{digest}.json"

    def get(self, params: dict[str, Any]) -> dict[str, Any]:
        """GET against the API, transparently cached and rate limited."""
        params = {**params, "format": "json"}
        cache_path = self._cache_path(params)

        if cache_path.exists():
            return json.loads(cache_path.read_text(encoding="utf-8"))

        self.limiter.wait()
        resp = self.session.get(API_URL, params=params, timeout=30)
        resp.raise_for_status()
        data = resp.json()

        if "error" in data:
            raise RuntimeError(f"Yugipedia API error: {data['error']}")

        cache_path.write_text(json.dumps(data), encoding="utf-8")
        return data


def fetch_wikitext(client: YugipediaClient, titles: list[str]) -> dict[str, str]:
    """Return {title: raw wikitext} for the given page titles (bundled in one request)."""
    params = {
        "action": "query",
        "prop": "revisions",
        "rvprop": "content",
        "titles": "|".join(titles),
        "formatversion": "2",
    }
    data = client.get(params)
    pages = data.get("query", {}).get("pages", [])

    result: dict[str, str] = {}
    for page in pages:
        if page.get("missing"):
            continue
        revisions = page.get("revisions")
        if not revisions:
            continue
        revision = revisions[0]
        content = revision["slots"]["main"]["content"] if "slots" in revision else revision["content"]
        result[page["title"]] = content
    return result


def find_template_calls(wikitext: str, template_name: str) -> list[str]:
    """Return every top-level '{{Template ... }}' block for `template_name`."""
    marker = "{{" + template_name
    calls: list[str] = []
    search_from = 0
    while True:
        start = wikitext.find(marker, search_from)
        if start == -1:
            break
        depth = 0
        i = start
        end = None
        while i < len(wikitext) - 1:
            two = wikitext[i : i + 2]
            if two == "{{":
                depth += 1
                i += 2
                continue
            if two == "}}":
                depth -= 1
                i += 2
                if depth == 0:
                    end = i
                    break
                continue
            i += 1
        if end is None:
            break  # unbalanced braces, stop
        calls.append(wikitext[start:end])
        search_from = end
    return calls


def split_template_params(call: str) -> list[str]:
    """Split a '{{Name | a=1 | b=[[X|Y]] }}' call into raw param strings."""
    inner = call[2:-2]  # strip outer {{ }}
    parts: list[str] = []
    depth = 0
    buf: list[str] = []
    i = 0
    while i < len(inner):
        two = inner[i : i + 2]
        if two in ("{{", "[["):
            depth += 1
            buf.append(two)
            i += 2
            continue
        if two in ("}}", "]]"):
            depth -= 1
            buf.append(two)
            i += 2
            continue
        ch = inner[i]
        if ch == "|" and depth == 0:
            parts.append("".join(buf))
            buf = []
            i += 1
            continue
        buf.append(ch)
        i += 1
    parts.append("".join(buf))
    return parts[1:]  # first part is the template name


def parse_material_list(raw_value: str) -> list[dict[str, Any]]:
    """Parse a 'f{n}_m{1,2}' value's bullet list into [{number, name, page_title}, ...]."""
    materials = []
    for line in raw_value.splitlines():
        match = MATERIAL_LINE_RE.match(line.strip())
        if not match:
            continue
        number, page_title, display = match.groups()
        name = display if display else page_title
        materials.append(
            {
                "number": int(number),
                "name": re.sub(r"\s*\(FMR\)\s*$", "", name),
                "page_title": page_title,
            }
        )
    return materials


def parse_fusion(call: str) -> dict[str, Any] | None:
    fields: dict[str, str] = {}
    for raw_param in split_template_params(call):
        if "=" not in raw_param:
            continue
        key, _, value = raw_param.partition("=")
        fields[key.strip()] = value.strip()

    result_page = fields.get("result")
    if not result_page:
        return None

    groups: dict[int, dict[str, list[dict[str, Any]]]] = {}
    for key, value in fields.items():
        match = GROUP_FIELD_RE.match(key)
        if not match:
            continue
        group_num, slot = int(match.group(1)), match.group(2)
        groups.setdefault(group_num, {})[f"material_{slot}"] = parse_material_list(value)

    material_groups = [
        {
            "material_1": groups[g].get("material_1", []),
            "material_2": groups[g].get("material_2", []),
        }
        for g in sorted(groups)
    ]

    return {
        "result": re.sub(r"\s*\(FMR\)\s*$", "", result_page),
        "result_page": result_page,
        "number": None,
        "material_groups": material_groups,
    }


def parse_fusion_page(wikitext: str) -> list[dict[str, Any]]:
    fusions = []
    for call in find_template_calls(wikitext, TEMPLATE_NAME):
        fusion = parse_fusion(call)
        if fusion is not None:
            fusions.append(fusion)

    # Section headings give us the card number for the result; match by
    # position since duplicate result names are possible across subpages.
    headings = [
        {"number": int(m.group(1)), "name": m.group(2)} for m in HEADING_RE.finditer(wikitext)
    ]
    for fusion, heading in zip(fusions, headings):
        fusion["number"] = heading["number"]

    return fusions


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "-o", "--output", default="fmr_fusions.json", help="Output JSON file path"
    )
    parser.add_argument(
        "--contact",
        default="cole.fin8@gmail.com",
        help="Contact info included in the User-Agent header, per API etiquette",
    )
    args = parser.parse_args()

    client = YugipediaClient(contact=args.contact)

    print(f"Fetching {len(FUSION_LIST_PAGES)} fusion list pages...", file=sys.stderr)
    wikitext_by_title = fetch_wikitext(client, FUSION_LIST_PAGES)

    fusions: list[dict[str, Any]] = []
    for title in FUSION_LIST_PAGES:
        wikitext = wikitext_by_title.get(title)
        if wikitext is None:
            print(f"WARNING: missing page {title!r}", file=sys.stderr)
            continue
        page_fusions = parse_fusion_page(wikitext)
        print(f"  {title}: {len(page_fusions)} fusions", file=sys.stderr)
        fusions.extend(page_fusions)

    fusions.sort(key=lambda f: (f["number"] is None, f["number"]))
    print(f"Parsed {len(fusions)} total fusions.", file=sys.stderr)

    output_path = Path(args.output)
    output_path.write_text(json.dumps(fusions, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {output_path.resolve()}", file=sys.stderr)


if __name__ == "__main__":
    main()
