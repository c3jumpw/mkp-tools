"""Checks that Vault text always shows as plain text (index.html v17's esc()).

Puts terms, topics and ideas whose fields hold HTML (an <img onerror>, <b>, a <script>
tag, ampersands) into the mocked relay, opens each Vault list, expands every card, and
checks that nothing ran and the text shows exactly as written.

usage: python3 vault_test.py <app_html> <out_dir>
Prints a JSON report; exits 1 if a check fails.

VERSION HISTORY
  v1  2026-12-07  First version.
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "capture.py")).read().split("\nwith sync_playwright() as p:")[0]
ns = {"__file__": os.path.join(HERE, "capture.py"), "__name__": "cap"}
exec(compile(src, "capture.py", "exec"), ns)
from playwright.sync_api import sync_playwright

M = ns["M"]
BAD = '<img src=x onerror="window.__pwned=(window.__pwned||0)+1"><b>bold</b> & <script>window.__pwned=9</script>'
M.TERMS.insert(0, dict(M.TERMS[0], id="t-bad", created_at="2026-12-31T09:00:00Z", term="<i>Term</i> " + BAD, definition=BAD, example_sentence=BAD, personal_notes=BAD,
                       subject="<u>Subject</u>, Plain", attachment_name="<x>.pdf", attachment_path="a/b.pdf"))
M.TOPICS.insert(0, dict(M.TOPICS[0], id="p-bad", created_at="2026-12-31T09:00:00Z", topic="Topic " + BAD, simple_explanation=BAD, full_explanation=BAD, personal_notes=BAD, subject="<u>S</u>"))
M.IDEAS.insert(0, dict(M.IDEAS[0], id="i-bad", created_at="2026-12-31T09:00:00Z", title="Idea " + BAD, summary=BAD, original_note=BAD, reflection=BAD, subject="<u>S</u>"))
REPORT, FAILS = {}, []


def check(name, ok, detail=None):
    REPORT[name] = detail if detail is not None else ok
    if not ok:
        FAILS.append(name)


with sync_playwright() as p:
    b = p.chromium.launch()
    page = ns["new_page"](b)
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.locator('.view-tab[data-view="vault"]').click()
    for tab, needle in (("#vaultSubtabTerms", "Term"), ("#vaultSubtabTopics", "Topic"), ("#vaultSubtabIdeas", "Idea")):
        if page.locator(tab).count():
            page.locator(tab).click()
        page.wait_for_selector(".vault-card")
        # The planted record shows its markup as text; if it were parsed, this text wouldn't exist.
        card = page.locator(".vault-card", has_text="window.__pwned")
        check(f"{needle}_card_found", card.count() == 1, card.count())
        if card.count():
            card.first.click()
            page.wait_for_timeout(300)
            card = page.locator(".vault-card", has_text="window.__pwned").first
            text = card.inner_text()
            check(f"{needle}_literal", "<img src=x" in text and "<b>bold</b>" in text and "<script>" in text, text[:160])
            check(f"{needle}_no_elements", card.locator("img, b, script, u, i").count() == 0)
    check("nothing_ran", page.evaluate("window.__pwned") is None, page.evaluate("window.__pwned"))
    check("no_page_errors", not errs, errs[:3])
    b.close()

REPORT["failed"] = FAILS
print(json.dumps(REPORT, indent=1))
sys.exit(1 if FAILS else 0)
