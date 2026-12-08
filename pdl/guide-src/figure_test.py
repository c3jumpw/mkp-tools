"""Exercises Vault figures (figure.js) in the real app with a mocked relay, offline.

Covers: the Figure block on an open topic (generate, preview, save, edit, remove), a saved
map, a saved figure of an unknown kind (treated as no figure), an entry with too little
text, pasting from a chat onto an entry, the relay's error message, and "From a chat" (pasted
text to a new topic). Figure text that looks like HTML must show as text and run nothing.

usage: python3 figure_test.py <app_html> <out_dir>
Prints a JSON report; exits 1 if a check fails.

VERSION HISTORY
  v1  2026-12-08  First version.
  v2  2026-12-08  figure.js v2: figures saved as a list, a second figure, cards, a marked
                  table's one-at-a-time view and its switch, icons, the richer editor lines.
"""
import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "capture.py")).read().split("\nwith sync_playwright() as p:")[0]
ns = {"__file__": os.path.join(HERE, "capture.py"), "__name__": "cap"}
exec(compile(src, "capture.py", "exec"), ns)
from playwright.sync_api import sync_playwright

M, OUT = ns["M"], sys.argv[2]
BAD = '<img src=x onerror="window.__pwned=1"><b>bold</b>'
TABLE = {"type": "table", "title": "Sample models " + BAD, "columns": ["Model", "Best for", "Weakness"],
         "rows": [["Alpha", "Long writing", "Slower"], ["Beta " + BAD, "Quick answers", "Less depth"]], "caption": "Read across each row."}
MAP = {"type": "map", "title": "Cost against capability", "xLabel": "Cost", "yLabel": "Capability",
       "points": [{"label": "Alpha", "x": 80, "y": 90}, {"label": "Beta", "x": 20, "y": 45}, {"label": "Gamma", "x": 0, "y": 100}]}
for t in M.TOPICS:
    t.pop("figure", None)   # the guide's sample figure would get in the way here
WIDE = {"type": "table", "title": "Wide table", "columns": ["Job", "Small", "Medium", "Large", "Huge"], "markLabel": "Default",
        "scale": {"low": "Cheaper", "high": "Deeper"}, "rowIcons": ["palette", "", "code"], "marks": [2, None, 3],
        "rows": [["Design", "Resize", "Create and edit", "Long proposals", "Rarely"], ["Research", "Lookups", "Summaries", "Deep comparisons", "Hard synthesis"],
                 ["Code", "Small edits", "Features", "Architecture " + BAD, "Hardest bugs"]]}
CARDS = {"type": "cards", "title": "As vehicles", "cards": [
    {"icon": "bike", "name": "Alpha", "tagline": "Quick trips", "meters": [{"label": "Speed", "value": 5}, {"label": "Thinking", "value": 1}], "points": ["Copy things"]},
    {"icon": "car", "name": "Beta " + BAD, "tagline": "Everyday trips", "badge": "Start here", "meters": [{"label": "Speed", "value": 4}], "points": ["Write an email"]}]}
# Saved as a list (v2) on one topic, and as a single figure (v1's shape) on the map topic.
M.TOPICS.insert(0, dict(M.TOPICS[0], id="fig-rich", created_at="2026-12-28T09:00:00Z", topic="Rich figures topic", figure=[WIDE, CARDS]))
M.TOPICS.insert(0, dict(M.TOPICS[0], id="fig-map", created_at="2026-12-30T09:00:00Z", topic="Saved map topic", figure=MAP))
M.TOPICS.insert(0, dict(M.TOPICS[0], id="fig-odd", created_at="2026-12-29T09:00:00Z", topic="Unknown figure topic", figure={"type": "pie", "title": "x", "html": BAD}))
CALLS = {"generate": [], "import": [], "patch": [], "post": []}
STATE = {"fail": False}
REPORT, FAILS = {}, []


def check(name, ok, detail=None):
    REPORT[name] = detail if detail is not None else ok
    if not ok:
        FAILS.append(name)


def relay(route, request):
    """Answers the figure routes and the topic saves; everything else goes to capture.py."""
    path, method = request.url.split("workers.dev")[1].split("?")[0], request.method
    if method == "OPTIONS":
        return route.fulfill(status=204, headers=ns["CORS"])
    body = json.loads(request.post_data or "{}") if method in ("POST", "PATCH") else None
    if path == "/figure/generate":
        CALLS["generate"].append(body)
        if STATE["fail"]:
            return ns["fulfill_json"](route, {"message": "The AI's figure couldn't be used: a table needs 2 to 6 columns (got 1). Try again, or pick a figure type."}, 422)
        return ns["fulfill_json"](route, {"figure": dict(TABLE, type=body.get("type") or "table") if (body.get("type") or "table") == "table" else {"type": "flow", "title": "Steps", "steps": [{"label": "One", "detail": "First."}, {"label": "Two"}]}})
    if path == "/figure/import":
        CALLS["import"].append(body)
        return ns["fulfill_json"](route, {"title": "Sample models compared", "subjects": ["AI", "Models"], "simple": "Three sample models suit different jobs.",
                                          "full": "Alpha\n- Best for: long writing", "figures": [TABLE, CARDS], "figure": TABLE})
    if path.startswith("/topics/") and method == "PATCH":
        CALLS["patch"].append({"id": path.split("/")[-1], "body": body})
        return ns["fulfill_json"](route, [body])
    if path == "/topics" and method == "POST":
        CALLS["post"].append(body)
        M.TOPICS.insert(0, dict(body, id="new-1", created_at="2026-12-31T10:00:00Z"))
        return ns["fulfill_json"](route, [body])
    return route.fallback()


def block(page, topic):
    """The Figure block of the open card for a topic."""
    return page.locator(".vault-card", has_text=topic).first.locator(".fig-block")


with sync_playwright() as p:
    b = p.chromium.launch()
    page = ns["new_page"](b)
    page.route("**/pdl-relay.c1-jumpw.workers.dev/figure/**", relay)
    page.route("**/pdl-relay.c1-jumpw.workers.dev/topics**", relay)
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.evaluate("window.confirm = () => true")
    page.locator('.view-tab[data-view="vault"]').click()
    check("paste_button_shown", page.locator("#vaultPasteBtn").is_visible())
    page.locator("#vaultSubtabTopics").click()
    page.wait_for_selector(".vault-card")

    # --- generate, preview, save ---
    page.locator(".vault-card", has_text="Second-order thinking").first.click()
    blk = block(page, "Second-order thinking")
    check("empty_state_buttons", blk.get_by_role("button", name="Generate figure").count() == 1 and blk.get_by_role("button", name="Paste from a chat").count() == 1)
    blk.get_by_role("button", name="Generate figure").click()
    blk.get_by_role("button", name="Best fit").click()
    page.wait_for_selector(".fig-table")
    check("card_still_open", page.locator(".vault-card", has_text="Second-order thinking").first.locator(".vault-detail").count() == 1)
    check("generate_sent_entry", CALLS["generate"][-1]["title"] == "Second-order thinking" and "and then what" in CALLS["generate"][-1]["text"], CALLS["generate"][-1]["title"])
    check("preview_not_saved", "not saved yet" in blk.inner_text().lower() and not CALLS["patch"])
    text = blk.inner_text()
    check("figure_text_literal", "<img src=x" in text and "<b>bold</b>" in text, text[:120])
    check("figure_no_injected_elements", blk.locator("img, b, script").count() == 0)
    check("table_shape", blk.locator(".fig-table thead th").count() == 3 and blk.locator(".fig-table tbody tr").count() == 2)
    page.screenshot(path=os.path.join(OUT, "figure-preview.png"))
    blk.get_by_role("button", name="Save figure").click()
    page.wait_for_selector(".fig-block >> text=Edit figure")
    check("saved_patch", len(CALLS["patch"]) == 1 and [f["type"] for f in CALLS["patch"][0]["body"]["figure"]] == ["table"] and list(CALLS["patch"][0]["body"].keys()) == ["figure"], CALLS["patch"][:1])

    # --- edit as lines ---
    blk.get_by_role("button", name="Edit figure").click()
    ta = blk.locator("textarea")
    lines = ta.input_value().split("\n")
    check("edit_lines", lines[1] == "Model | Best for | Weakness" and lines[0].startswith("Title: Sample models"), lines[:2])
    ta.fill("Title: My models\nModel | Best for\nAlpha | Writing\nBeta | Speed\nGamma | Images\nCaption: Mine")
    blk.get_by_role("button", name="Save figure").click()
    page.wait_for_selector(".fig-block >> text=My models")
    fig = CALLS["patch"][-1]["body"]["figure"][0]
    check("edit_saved", fig["title"] == "My models" and fig["columns"] == ["Model", "Best for"] and len(fig["rows"]) == 3 and fig["caption"] == "Mine", fig)
    blk.get_by_role("button", name="Edit figure").click()
    blk.locator("textarea").fill("Title: Broken\nOnly one column")
    blk.get_by_role("button", name="Save figure").click()
    page.wait_for_timeout(200)
    check("edit_refuses_bad_shape", "needs 2 to 6 columns" in blk.inner_text() and len(CALLS["patch"]) == 2, blk.locator(".fig-status").inner_text())
    blk.get_by_role("button", name="Cancel").click()

    # --- redo as another kind, then the relay's error message ---
    blk.get_by_role("button", name="Redo").click()
    blk.get_by_role("button", name="Flow").click()
    page.wait_for_selector(".fig-flow")
    check("flow_drawn", CALLS["generate"][-1]["type"] == "flow" and blk.locator(".fig-step").count() == 2)
    blk.get_by_role("button", name="Cancel").click()
    check("cancel_keeps_saved", blk.locator("table.fig-table").count() == 1 and blk.locator(".fig-flow").count() == 0)
    STATE["fail"] = True
    blk.get_by_role("button", name="Redo").click()
    blk.get_by_role("button", name="Table").click()
    page.wait_for_selector(".fig-block >> text=Try again")
    check("error_shown", "couldn't be used" in blk.inner_text(), blk.locator(".fig-status").inner_text())
    STATE["fail"] = False
    blk.get_by_role("button", name="Back").click()

    # --- a second figure beside the first, then remove the first ---
    blk.get_by_role("button", name="Add a figure").click()
    blk.get_by_role("button", name="Flow").click()
    page.wait_for_selector(".fig-flow")
    blk.get_by_role("button", name="Save figure").click()
    page.wait_for_selector(".fig-block >> text=Figures")
    check("two_figures_saved", [f["type"] for f in CALLS["patch"][-1]["body"]["figure"]] == ["table", "flow"] and blk.locator(".fig").count() == 2)
    blk.get_by_role("button", name="Remove").first.click()
    page.wait_for_timeout(300)
    check("first_removed", [f["type"] for f in CALLS["patch"][-1]["body"]["figure"]] == ["flow"] and blk.locator(".fig").count() == 1)

    # --- remove ---
    blk.get_by_role("button", name="Remove").click()
    page.wait_for_selector(".fig-block >> text=Generate figure")
    check("removed", CALLS["patch"][-1]["body"] == {"figure": None}, CALLS["patch"][-1])

    # --- paste from a chat onto the entry ---
    blk.get_by_role("button", name="Paste from a chat").click()
    blk.locator("textarea").fill("| Model | Best for |\n| Alpha | Long writing |\n| Beta | Quick answers |")
    blk.get_by_role("button", name="Make figure").click()
    page.wait_for_selector(".fig-table")
    check("paste_sent_text", "Alpha | Long writing" in CALLS["generate"][-1]["text"] and CALLS["generate"][-1]["title"] == "Second-order thinking")
    blk.get_by_role("button", name="Cancel").click()

    # --- a saved map, an unknown kind, an entry with no text ---
    page.locator(".vault-card", has_text="Saved map topic").first.click()
    blk = block(page, "Saved map topic")
    check("map_drawn", blk.locator("svg circle").count() == 3 and blk.locator(".fig-map-key li").count() == 3)
    box = blk.locator("svg").bounding_box()
    dots = blk.locator("svg circle").evaluate_all("els => els.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })")
    check("map_dots_inside", all(d[0] >= box["x"] and d[1] >= box["y"] and d[2] <= box["x"] + box["width"] and d[3] <= box["y"] + box["height"] for d in dots))
    page.screenshot(path=os.path.join(OUT, "figure-map.png"))
    # --- a marked five-column table (one at a time on a phone) and cards ---
    page.locator(".vault-card", has_text="Rich figures topic").first.click()
    blk = block(page, "Rich figures topic")
    check("rich_two_drawn", blk.locator(".fig").count() == 2 and blk.get_by_role("button", name="Add a figure").count() == 1)
    one = blk.locator(".fig-one")
    check("phone_opens_one_at_a_time", one.count() == 1 and blk.locator("table.fig-table").count() == 0 and blk.locator(".fig-scale").inner_text().split() == ["Cheaper", "Deeper"])
    check("first_row_cells", one.locator(".fig-one-cell").count() == 4 and "DEFAULT" in one.locator(".fig-one-cell.fig-mark").inner_text().upper() and "Create and edit" in one.locator(".fig-one-cell.fig-mark").inner_text())
    check("row_icons", one.locator(".fig-one-row svg").count() == 2)
    one.get_by_role("button", name="Research").click()
    check("row_switches", "Deep comparisons" in blk.locator(".fig-one-cells").inner_text() and blk.locator(".fig-one-cell.fig-mark").count() == 0 and blk.locator('.fig-one-row[aria-pressed="true"]').inner_text() == "Research")
    blk.get_by_role("button", name="Show the whole table").click()
    check("grid_view", blk.locator("table.fig-table td.fig-mark").count() == 2 and blk.locator("table.fig-table tbody tr").count() == 3)
    blk.get_by_role("button", name="Show one at a time").click()
    check("back_to_one", blk.locator(".fig-one").count() == 1)
    cards = blk.locator(".fig-card")
    check("cards_drawn", cards.count() == 2 and blk.locator(".fig-card-pick").count() == 1 and cards.first.locator(".fig-dot.on").count() == 6 and cards.first.locator(".fig-card-icon svg").count() == 1)
    check("rich_text_literal", "<b>bold</b>" in blk.inner_text() and blk.locator("img, b, script").count() == 0)
    blk.get_by_role("button", name="Edit figure").first.click()
    lines = blk.locator("textarea").input_value().split("\n")
    check("rich_edit_lines", lines[1] == "Scale: Cheaper -> Deeper" and lines[2] == "Mark label: Default" and lines[4] == "[palette] Design | Resize | *Create and edit | Long proposals | Rarely", lines[:5])
    check("icon_names_listed", blk.locator(".fig-icon-chip").count() == 50)
    blk.locator("textarea").fill("Title: Wide table\nJob | Small | Medium | Large\n[rocket] Design | *Resize | Create | Long\n[nonsense] Code | Edits | Features | *Architecture")
    blk.get_by_role("button", name="Save figure").click()
    page.wait_for_timeout(300)
    f0 = CALLS["patch"][-1]["body"]["figure"][0]
    check("rich_edit_saved", f0["rowIcons"] == ["rocket", ""] and f0["marks"] == [1, 3] and "scale" not in f0 and CALLS["patch"][-1]["body"]["figure"][1]["type"] == "cards", f0)
    blk.get_by_role("button", name="Edit figure").nth(1).click()
    lines = blk.locator("textarea").input_value().split("\n")
    check("cards_edit_lines", lines[1] == "# [bike] Alpha — Quick trips" and "Speed: 5" in lines and "- Copy things" in lines and "Badge: Start here" in lines, lines[:6])
    blk.get_by_role("button", name="Cancel").click()

    page.locator(".vault-card", has_text="Unknown figure topic").first.click()
    blk = block(page, "Unknown figure topic")
    check("unknown_kind_is_no_figure", blk.locator(".fig").count() == 0 and blk.get_by_role("button", name="Generate figure").count() == 1)
    page.locator(".vault-card", has_text="Delayed gratification").first.click()
    blk = block(page, "Delayed gratification")
    n = len(CALLS["generate"])
    blk.get_by_role("button", name="Generate figure").click()
    check("thin_entry_asks_for_text", "little more text" in blk.inner_text() and len(CALLS["generate"]) == n)
    over = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
    check("no_sideways_scroll", not over)

    # --- From a chat: pasted text becomes a topic ---
    page.locator("#vaultPasteBtn").click()
    sheet = page.locator(".fig-sheet")
    sheet.get_by_role("button", name="Make topic").click()
    check("import_needs_text", "little more" in sheet.inner_text())
    sheet.locator("textarea").fill("| Model | Best for | Weakness |\n| Alpha | Long writing | Slower |\n| Beta | Quick answers | Less depth |")
    sheet.get_by_role("button", name="Make topic").click()
    page.wait_for_selector(".fig-sheet .fig-table")
    check("import_two_figures", sheet.locator(".fig").count() == 2 and sheet.locator(".fig-card").count() == 2)
    check("import_review", sheet.locator("input").input_value() == "Sample models compared" and "Three sample models" in sheet.inner_text() and not CALLS["post"])
    check("import_text_literal", sheet.locator("img, b").count() == 0 and "<b>bold</b>" in sheet.inner_text())
    page.screenshot(path=os.path.join(OUT, "figure-import.png"))
    sheet.locator("input").fill("AI models compared")
    sheet.get_by_role("button", name="Save as topic").click()
    page.wait_for_selector(".fig-overlay", state="detached")
    rec = CALLS["post"][-1] if CALLS["post"] else {}
    check("import_saved", rec.get("topic") == "AI models compared" and rec.get("subject") == "AI, Models" and [f["type"] for f in (rec.get("figure") or [])] == ["table", "cards"] and rec.get("full_explanation", "").startswith("Alpha"), rec)
    page.wait_for_selector(".vault-card >> text=AI models compared")
    check("topics_list_shows_it", page.locator("#vaultSubtabTopics.active").count() == 1)
    page.locator("#vaultPasteBtn").click()
    page.keyboard.press("Escape")
    check("escape_closes_sheet", page.locator(".fig-overlay").count() == 0)

    check("nothing_ran", page.evaluate("window.__pwned") is None)
    check("no_page_errors", not errs, errs[:3])
    check("no_unhandled", not ns["UNHANDLED"], ns["UNHANDLED"][:3])
    b.close()

REPORT["failed"] = FAILS
print(json.dumps(REPORT, indent=1))
sys.exit(1 if FAILS else 0)
