#!/usr/bin/env python3
"""
Fetch all Yu-Gi-Oh! Forbidden Memories (PSX) card data from the Yugipedia
MediaWiki API and dump it to a single JSON file.

Follows the etiquette described at https://yugipedia.com/wiki/Yugipedia:API :
  - Sets a descriptive User-Agent with contact info.
  - Limits requests to 1/second (see RATE_LIMIT_SECONDS).
  - Bundles multiple page titles into a single request with '|'.
  - Caches every raw API response to disk so re-running the script does not
    re-request resources that were already fetched (etiquette recommends
    caching for up to 30 days instead of re-hitting the API).

Usage:
    pip install requests
    python fetch_fmr_cards.py [-o OUTPUT.json] [--contact "you@example.com"]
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
CATEGORY = "Category:Yu-Gi-Oh! Forbidden Memories cards"
RATE_LIMIT_SECONDS = 1.0  # site etiquette: no more than 1 request/second
CACHE_DIR = Path(__file__).parent / ".fmr_api_cache"
TITLES_PER_BATCH = 50  # safe multivalue limit for non-bot API users

TEMPLATE_NAME = "FMR card"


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
                    "FMR-CardDataFetcher/1.0 "
                    f"(personal script fetching Forbidden Memories card data; {contact})"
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


def fetch_category_titles(client: YugipediaClient, category: str) -> list[str]:
    """Recursively collect every page title in `category` and its subcategories."""
    titles: list[str] = []
    subcats: list[str] = []

    cmcontinue = None
    while True:
        params = {
            "action": "query",
            "list": "categorymembers",
            "cmtitle": category,
            "cmlimit": "500",
            "cmprop": "title|type",
        }
        if cmcontinue:
            params["cmcontinue"] = cmcontinue

        data = client.get(params)
        members = data.get("query", {}).get("categorymembers", [])
        for member in members:
            if member["type"] == "subcat":
                subcats.append(member["title"])
            elif member["type"] == "page":
                titles.append(member["title"])

        cmcontinue = data.get("continue", {}).get("cmcontinue")
        if not cmcontinue:
            break

    for subcat in subcats:
        titles.extend(fetch_category_titles(client, subcat))

    return titles


def fetch_wikitext_batch(client: YugipediaClient, titles: list[str]) -> dict[str, str]:
    """Return {title: raw wikitext} for a batch of <= TITLES_PER_BATCH titles."""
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
        # Older MediaWiki (no slots support) puts content directly on the
        # revision; newer installs nest it under slots.main.content.
        revision = revisions[0]
        if "slots" in revision:
            content = revision["slots"]["main"]["content"]
        else:
            content = revision["content"]
        result[page["title"]] = content
    return result


def extract_template_call(wikitext: str, template_name: str) -> str | None:
    """Return the raw '{{Template ... }}' block for `template_name`, handling nesting."""
    start_marker = "{{" + template_name
    start = wikitext.find(start_marker)
    if start == -1:
        return None

    depth = 0
    i = start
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
                return wikitext[start:i]
            continue
        i += 1
    return None  # unbalanced braces, give up


def split_template_params(call: str) -> list[str]:
    """Split a '{{Name | a=1 | b=[[X|Y]] }}' call into raw param strings."""
    inner = call[2:-2]  # strip outer {{ }}
    # drop the leading template name (up to the first top-level '|')
    parts: list[str] = []
    depth = 0
    buf: list[str] = []
    i = 0
    while i < len(inner):
        ch = inner[i]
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
        if ch == "|" and depth == 0:
            parts.append("".join(buf))
            buf = []
            i += 1
            continue
        buf.append(ch)
        i += 1
    parts.append("".join(buf))
    return parts[1:]  # first part is the template name


def clean_wikitext_value(value: str) -> str:
    """Light cleanup of common wiki markup so values read as plain text."""
    value = value.strip()
    value = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", value)  # [[A|B]] -> B
    value = re.sub(r"\[\[([^\]]*)\]\]", r"\1", value)  # [[A]] -> A
    value = value.replace("'''", "").replace("''", "")
    value = value.replace("<br>", " ").replace("<br/>", " ").replace("<br />", " ")
    return value.strip()


def coerce_value(value: str):
    if re.fullmatch(r"-?\d+", value):
        return int(value)
    return value


def parse_card(title: str, wikitext: str) -> dict[str, Any] | None:
    call = extract_template_call(wikitext, TEMPLATE_NAME)
    if call is None:
        return None  # not a card page (e.g. a list/gallery page)

    fields: dict[str, Any] = {}
    for raw_param in split_template_params(call):
        if "=" not in raw_param:
            continue
        key, _, value = raw_param.partition("=")
        key = key.strip()
        value = clean_wikitext_value(value)
        if not key:
            continue
        fields[key] = coerce_value(value)

    display_name = fields.pop("main", None) or re.sub(r"\s*\(FMR\)\s*$", "", title)

    return {"name": display_name, "page_title": title, **fields}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "-o", "--output", default="fmr_cards.json", help="Output JSON file path"
    )
    parser.add_argument(
        "--contact",
        default="cole.fin8@gmail.com",
        help="Contact info included in the User-Agent header, per API etiquette",
    )
    args = parser.parse_args()

    client = YugipediaClient(contact=args.contact)

    print(f"Fetching page list from '{CATEGORY}'...", file=sys.stderr)
    titles = fetch_category_titles(client, CATEGORY)
    titles = sorted(set(titles))
    print(f"Found {len(titles)} candidate pages.", file=sys.stderr)

    cards: list[dict[str, Any]] = []
    for i in range(0, len(titles), TITLES_PER_BATCH):
        batch = titles[i : i + TITLES_PER_BATCH]
        print(
            f"Fetching content {i + 1}-{min(i + len(batch), len(titles))} of {len(titles)}...",
            file=sys.stderr,
        )
        wikitext_by_title = fetch_wikitext_batch(client, batch)
        for title in batch:
            wikitext = wikitext_by_title.get(title)
            if wikitext is None:
                continue
            card = parse_card(title, wikitext)
            if card is not None:
                cards.append(card)

    cards.sort(key=lambda c: c.get("name", ""))
    print(f"Parsed {len(cards)} cards.", file=sys.stderr)

    output_path = Path(args.output)
    output_path.write_text(json.dumps(cards, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Wrote {output_path.resolve()}", file=sys.stderr)


if __name__ == "__main__":
    main()
