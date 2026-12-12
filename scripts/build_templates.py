"""Build the legal template dataset in templates/ from Common Paper's public repos.

Usage:
    python scripts/build_templates.py <dir-with-cloned-CommonPaper-repos>

Each repo is expected at <dir>/<repo-name> (e.g. git clone
https://github.com/CommonPaper/CSA). The script copies each agreement's
Markdown into templates/ and writes templates/catalog.json, which lists the
fillable fields each template references.
"""

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "templates"

# Span classes Common Paper uses to mark a term defined outside the standard
# terms (cover page, order form, etc.); the system fills these for the user.
FIELD_SOURCES = {
    "coverpage_link": "cover_page",
    "keyterms_link": "key_terms",
    "orderform_link": "order_form",
    "sow_link": "statement_of_work",
    "businessterms_link": "business_terms",
}
FIELD_RE = re.compile(r'<span class="(\w+_link)">(.*?)</span>', re.S)
BRACKET_RE = re.compile(r"\[([^\[\]]+)\](?!\()")

TEMPLATES = [
    {
        "id": "mutual-nda",
        "name": "Mutual Non-Disclosure Agreement",
        "description": "Two-way NDA for sharing confidential information while evaluating a business relationship.",
        "repo": "Mutual-NDA",
        "files": {"standard_terms": "Mutual-NDA.md", "cover_page": "Mutual-NDA-coverpage.md"},
        "standard_url": "https://commonpaper.com/standards/mutual-nda/1.0",
        "version": "1.0",
    },
    {
        "id": "cloud-service-agreement",
        "name": "Cloud Service Agreement",
        "description": "Terms for selling and buying SaaS / cloud software, used with an order form.",
        "repo": "CSA",
        "files": {"standard_terms": "CSA.md"},
        "standard_url": "https://commonpaper.com/standards/cloud-service-agreement/1.0",
        "version": "1.0",
    },
    {
        "id": "data-processing-agreement",
        "name": "Data Processing Agreement",
        "description": "GDPR-style terms governing how a provider processes personal data for a customer.",
        "repo": "DPA",
        "files": {"standard_terms": "DPA.md"},
        "standard_url": "https://commonpaper.com/standards/data-processing-agreement/1.0",
        "version": "1.0",
    },
    {
        "id": "professional-services-agreement",
        "name": "Professional Services Agreement",
        "description": "Terms for services engagements delivered under statements of work.",
        "repo": "PSA",
        "files": {"standard_terms": "psa.md"},
        "standard_url": "https://commonpaper.com/standards/professional-services-agreement/1.0",
        "version": "1.0",
    },
    {
        "id": "service-level-agreement",
        "name": "Service Level Agreement",
        "description": "Uptime and support response commitments, with service credits, for a cloud service.",
        "repo": "SLA",
        "files": {"standard_terms": "sla.md"},
        "standard_url": "https://commonpaper.com/standards/service-level-agreement/2.0",
        "version": "2.0",
    },
    {
        "id": "business-associate-agreement",
        "name": "Business Associate Agreement",
        "description": "HIPAA agreement for handling protected health information on behalf of a covered entity.",
        "repo": "BAA",
        "files": {"standard_terms": "BAA.md"},
        "standard_url": "https://commonpaper.com/standards/business-associate-agreement/1.0",
        "version": "1.0",
    },
    {
        "id": "software-license-agreement",
        "name": "Software License Agreement",
        "description": "Terms for licensing installed / on-premise software.",
        "repo": "Software-License-Agreement",
        "files": {"standard_terms": "Software-License-Agreement.md"},
        "standard_url": "https://commonpaper.com/standards/software-license-agreement/1.0",
        "version": "1.0",
    },
    {
        "id": "partnership-agreement",
        "name": "Partnership Agreement",
        "description": "Terms for a business partnership, with each party's obligations and any payments set on the cover page.",
        "repo": "Partnership-Agreement",
        "files": {"standard_terms": "Partnership-Agreement.md"},
        "standard_url": "https://commonpaper.com/standards/partnership-agreement/1.0",
        "version": "1.0",
    },
    {
        "id": "pilot-agreement",
        "name": "Pilot Agreement",
        "description": "Short-term trial or proof-of-concept use of a product before a full purchase.",
        "repo": "Pilot-Agreement",
        "files": {"standard_terms": "Pilot-Agreement.md"},
        "standard_url": "https://commonpaper.com/standards/pilot-agreement",
        "version": None,
    },
    {
        "id": "design-partner-agreement",
        "name": "Design Partner Agreement",
        "description": "Early-access program where a customer gets a pre-release product in exchange for feedback.",
        "repo": "Design-Partner-Agreement",
        "files": {"standard_terms": "design-partner-agreement.md"},
        "standard_url": "https://commonpaper.com/standards/design-partner-agreement/1.0",
        "version": "1.0",
    },
    {
        "id": "ai-addendum",
        "name": "AI Addendum",
        "description": "Addendum covering AI features: training on customer data, outputs and related rights.",
        "repo": "AI-Addendum",
        "files": {"standard_terms": "AI-Addendum.md"},
        "standard_url": "https://commonpaper.com/standards/ai-addendum/1.0",
        "version": "1.0",
    },
]


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", text)).strip()


def extract_fields(markdown: str) -> list[dict]:
    """Unique linked terms, in order of first use, with where they are defined."""
    seen: dict[str, dict] = {}
    for cls, label in FIELD_RE.findall(markdown):
        name = clean(label)
        # Fold possessives so "Customer’s" and "Customer" are one field.
        name = re.sub(r"[’']s?$", "", name)
        if name and name not in seen:
            seen[name] = {"name": name, "source": FIELD_SOURCES.get(cls, cls)}
    return list(seen.values())


def extract_placeholders(markdown: str) -> list[str]:
    """Bracketed blanks such as [Fill in state] in a cover page."""
    found = []
    for raw in BRACKET_RE.findall(markdown):
        text = clean(raw)
        if text and text.lower() not in ("x", "") and text not in found:
            found.append(text)
    return found


def git_sha(repo: Path) -> str | None:
    try:
        return subprocess.check_output(
            ["git", "-C", str(repo), "rev-parse", "HEAD"], text=True
        ).strip()
    except (OSError, subprocess.CalledProcessError):
        return None


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = Path(sys.argv[1])
    OUT.mkdir(exist_ok=True)
    catalog = []
    for t in TEMPLATES:
        repo = src / t["repo"]
        files = {}
        fields: list[dict] = []
        placeholders: list[str] = []
        for role, filename in t["files"].items():
            target = f"{t['id']}{'' if role == 'standard_terms' else '-' + role.replace('_', '-')}.md"
            shutil.copyfile(repo / filename, OUT / target)
            text = (repo / filename).read_text(encoding="utf-8")
            files[role] = target
            for f in extract_fields(text):
                if f["name"] not in {x["name"] for x in fields}:
                    fields.append(f)
            if role == "cover_page":
                placeholders = extract_placeholders(text)
        entry = {
            "id": t["id"],
            "name": t["name"],
            "description": t["description"],
            "version": t["version"],
            "files": files,
            "fields": fields,
            "source": {
                "publisher": "Common Paper",
                "repository": f"https://github.com/CommonPaper/{t['repo']}",
                "commit": git_sha(repo),
                "standard_url": t["standard_url"],
            },
            "license": "CC-BY-4.0",
        }
        if placeholders:
            entry["cover_page_placeholders"] = placeholders
        catalog.append(entry)
    (OUT / "catalog.json").write_text(
        json.dumps({"templates": catalog}, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(catalog)} templates to {OUT}")


if __name__ == "__main__":
    main()
