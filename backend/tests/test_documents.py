"""documents.json must stay in step with catalog.json and the templates."""

import json
import re
from datetime import date

import pytest

from app.config import REPO_ROOT
from app.documents import DOCS, NDA_ID, apply_updates, build_doc_prompt, missing_required, patch_model

CATALOG = {t["id"]: t for t in json.loads((REPO_ROOT / "catalog.json").read_text(encoding="utf-8"))["templates"]}
GENERIC = [d for d in DOCS.values() if d.id != NDA_ID]
SPAN = re.compile(r'<span class="(?:coverpage|keyterms|orderform|sow|businessterms)_link">(.*?)</span>')
# Catalog fields that its template never uses. They still get a row on the cover page.
UNUSED_IN_TEMPLATE = {
    ("cloud-service-agreement", "Provider Covered Claims"),
    ("cloud-service-agreement", "Provider Covered Claim"),
    ("professional-services-agreement", "Provider Covered Claims"),
    ("professional-services-agreement", "Provider Covered Claim"),
    ("software-license-agreement", "Provider Covered Claims"),
    ("software-license-agreement", "Provider Covered Claim"),
    ("data-processing-agreement", "Provider Security Contact"),
}


def names(doc):
    return {n for f in doc.fields for n in (f.label, *f.aliases)}


def template_terms(doc):
    text = (REPO_ROOT / "templates" / doc.filename).read_text(encoding="utf-8")
    # "Customer's" refers to the Customer.
    return {re.sub(r"[’']s$", "", term) for term in SPAN.findall(text)}


def test_every_catalog_document_is_offered():
    assert set(DOCS) == set(CATALOG)
    assert next(iter(DOCS)) == NDA_ID  # the default comes first


@pytest.mark.parametrize("doc", DOCS.values(), ids=lambda d: d.id)
def test_details_match_the_catalog(doc):
    entry = CATALOG[doc.id]
    assert (doc.name, doc.description, doc.filename) == (entry["name"], entry["description"], entry["filename"])
    assert doc.standardUrl == entry["source"]["standard_url"]


@pytest.mark.parametrize("doc", GENERIC, ids=lambda d: d.id)
def test_fields_cover_the_catalog_and_the_template(doc):
    keys = [f.key for f in doc.fields]
    assert len(keys) == len(set(keys)), "duplicate field keys"
    assert {f["name"] for f in CATALOG[doc.id]["fields"]} <= names(doc)
    assert template_terms(doc) <= names(doc), "the template uses a term with no field"
    for name in names(doc) - template_terms(doc):
        assert (doc.id, name) in UNUSED_IN_TEMPLATE, f"{name} is not in the template"


@pytest.mark.parametrize("doc", GENERIC, ids=lambda d: d.id)
def test_parties_are_required_fields(doc):
    assert len(doc.parties) == 2
    assert all(doc.field(key) and doc.field(key).required for key in doc.parties)


@pytest.mark.parametrize("doc", GENERIC, ids=lambda d: d.id)
def test_patch_schema_is_all_optional(doc):
    schema = patch_model(doc.id).model_json_schema()
    assert set(schema["properties"]) == {f.key for f in doc.fields}
    assert "required" not in schema


def test_apply_updates_skips_unknown_keys_and_blanks():
    doc = DOCS["pilot-agreement"]
    values, notes = apply_updates(
        doc, {"customer": "Acme"}, {"customer": " ", "salary": "1", "provider": " Globex ", "pilotPeriod": None}
    )
    assert values == {"customer": "Acme", "provider": "Globex"}
    assert notes == []


def test_apply_updates_rejects_long_values():
    doc = DOCS["pilot-agreement"]
    values, notes = apply_updates(doc, {}, {"customer": "x" * 2001})
    assert values == {}
    assert notes == ["(I couldn't use that value for Customer.)"]


def test_missing_required_ignores_optional_fields():
    doc = DOCS["design-partner-agreement"]
    filled = {f.key: "x" for f in doc.fields if f.required}
    assert missing_required(doc, filled) == []
    assert [f.key for f in missing_required(doc, {})][:2] == ["provider", "partner"]


def test_doc_prompt_lists_fields_and_other_documents():
    doc = DOCS["service-level-agreement"]
    prompt = build_doc_prompt(doc, {"customer": "Acme"}, date(2026, 12, 13))
    assert "Today is 2026-12-13" in prompt
    assert "- targetUptime (Target Uptime, required): Promised availability" in prompt
    assert '"customer": "Acme"' in prompt
    assert "- mutual-nda: Mutual Non-Disclosure Agreement." in prompt
    assert "You are now drafting: service-level-agreement" in prompt
