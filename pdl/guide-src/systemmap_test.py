"""Checks the System map (system.html + system-map.json) and its button in the app, offline.

Serves the pdl folder on localhost (a secure context, so the code check can hash) and
answers every outside request locally: relay, jsDelivr, the GitHub API and the old address.
Nothing reaches the real services.

usage: python3 systemmap_test.py <pdl_dir> <out_dir>
  TECH_CODE=<code>   also types the technical-admin code at the gate (never stored here);
                     without it the test unlocks the device directly.
Writes screenshots and the exported HTML and PDF to out_dir, and prints a JSON report.

VERSION HISTORY
  v1  2026-12-07  First version: gate, map, live checks, details, preview, exports, app button.
  v2  2026-12-07  The mock relay answers like relay v3 (version, studyConfigured, /study/courses).
"""
import functools, http.server, json, os, re, socketserver, sys, threading
from playwright.sync_api import sync_playwright

PDL, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
CODE = os.environ.get("TECH_CODE")
HASH = re.search(r'TECH_HASH = "([0-9a-f]{64})"', open(os.path.join(PDL, "system.html"), encoding="utf-8").read()).group(1)
CORS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*",
        "Access-Control-Expose-Headers": "x-ratelimit-remaining"}
REPORT = {}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


httpd = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=PDL))
threading.Thread(target=httpd.serve_forever, daemon=True).start()
BASE = f"http://localhost:{httpd.server_address[1]}/"


def handler(allowed):
    """Route handler: local files pass through; outside services get canned answers."""
    def h(route, request):
        u = request.url
        if u.startswith(BASE):
            return route.continue_()
        if request.method == "OPTIONS":
            return route.fulfill(status=204, headers=CORS)
        if "pdl-relay" in u and u.endswith("/health"):
            return route.fulfill(status=200, headers=CORS, json={"ok": True, "version": 3, "owner": "c1jumpw", "repo": "mkp-tools", "branch": "main",
                                                                "allowed": allowed, "vaultConfigured": True, "definitionsConfigured": True,
                                                                "studyConfigured": True, "studyVersion": 1})
        if "pdl-relay" in u and "/study/courses" in u:
            return route.fulfill(status=200, headers=CORS, json={"courses": [{"id": "comptia-security-plus-sy0-701"}]})
        if "pdl-relay" in u and "/vault" in u:
            return route.fulfill(status=200, headers=CORS, json=[{"id": i, "term": f"t{i}"} for i in range(16)])
        if "pdl-relay" in u:
            return route.fulfill(status=404, headers=CORS, json={"message": "Not found"})
        if "cdn.jsdelivr.net" in u:
            return route.fulfill(status=200, headers=CORS, json={})
        if "api.github.com/repos/c1jumpw/mkp-tools" in u and "/contents/" not in u:
            return route.fulfill(status=200, headers=dict(CORS, **{"x-ratelimit-remaining": "57"}), json={"full_name": "c1jumpw/mkp-tools"})
        if "api.github.com" in u:
            return route.fulfill(status=200, headers=CORS, json=[])
        if "c1jumpw.github.io" in u:
            return route.fulfill(status=200, headers=CORS, body="<title>My PD has moved</title>My PD has moved")
        return route.abort()
    return h


def page_for(browser, allowed, unlocked, w=390, h=844, theme="dark", mobile=True):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if mobile else 1,
                              is_mobile=mobile, has_touch=mobile, accept_downloads=True)
    ctx.route("**/*", handler(allowed))
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    init = {"pdl_unlocked_v1": "1", "pdl_theme_v1": theme, "pdl_whatsnew_v1": json.dumps({"everyone": "9999", "admin": "9999"})}
    if unlocked:
        init["pdl_techadmin_v1"] = HASH
    page.add_init_script("(o => { for (const k in o) localStorage.setItem(k, o[k]); })(%s)" % json.dumps(init))
    return page, errors


def checks_state(page):
    return page.evaluate("[...document.querySelectorAll('#checks li')].map(li => [li.querySelector('b').textContent, li.className])")


with sync_playwright() as p:
    b = p.chromium.launch()

    # 1. Gate on a new device
    page, errs = page_for(b, ["pdl/media"], unlocked=False)
    page.goto(BASE + "system.html")
    page.wait_for_selector("#gate:not([hidden])")
    page.fill("#gateCode", "000000" if CODE != "000000" else "111111")
    page.click("#gateForm button")
    page.wait_for_timeout(300)
    REPORT["gate_wrong_code"] = page.text_content("#gateErr")
    page.screenshot(path=os.path.join(OUT, "gate.png"))
    if CODE:
        page.fill("#gateCode", CODE)
        page.click("#gateForm button")
        page.wait_for_selector("#main:not([hidden])", timeout=5000)
        REPORT["gate_right_code"] = page.evaluate("localStorage.getItem('pdl_techadmin_v1') === %s" % json.dumps(HASH))
    REPORT["gate_errors"] = errs
    page.context.close()

    # 2. Healthy setup, phone: map, checks, details, preview, exports
    page, errs = page_for(b, ["pdl/media"], unlocked=True)
    page.goto(BASE + "system.html?embed=1&theme=dark")
    page.wait_for_selector("#verdict .dot.ok", timeout=15000)
    REPORT["healthy_verdict"] = page.text_content("#verdict")
    REPORT["healthy_checks"] = checks_state(page)
    REPORT["nodes_drawn"] = page.locator("#canvas [data-node]").count()
    page.screenshot(path=os.path.join(OUT, "phone-top.png"))
    page.locator('#canvas [data-node="rKeys"]').click()
    REPORT["detail_title"] = page.text_content("#detail h3")
    page.locator("#detail").scroll_into_view_if_needed()
    page.screenshot(path=os.path.join(OUT, "phone-detail.png"))
    with page.expect_download() as d:
        page.click("#exportHtml")
    d.value.save_as(os.path.join(OUT, "export.html"))
    with page.expect_download(timeout=30000) as d:
        page.click("#exportPdf")
    d.value.save_as(os.path.join(OUT, "export.pdf"))
    REPORT["export_say"] = page.text_content("#exportSay")
    REPORT["prompt_starts"] = page.input_value("#prompt")[:60]
    page.click('[data-prompt="chat"]')
    REPORT["chat_prompt_has_json"] = '"nodes"' in page.input_value("#prompt")
    page.click("#previewBox summary")
    page.fill("#previewJson", "{not json")
    page.click("#previewDraw")
    REPORT["preview_bad"] = page.text_content("#previewSay")
    m = json.load(open(os.path.join(PDL, "system-map.json")))
    m["version"] += 1
    m["nodes"].append({"id": "extra", "col": 1, "row": 0, "kind": "box", "title": "New part", "text": "Added in a preview."})
    page.fill("#previewJson", "```json\n" + json.dumps(m) + "\n```")
    page.click("#previewDraw")
    REPORT["preview_ok"] = page.text_content("#previewSay")
    REPORT["preview_nodes"] = page.locator("#canvas [data-node]").count()
    m["nodes"].append({"id": "clash", "col": 1, "row": 0, "kind": "box", "title": "Clash", "text": ""})
    page.fill("#previewJson", json.dumps(m))
    page.click("#previewDraw")
    REPORT["preview_clash"] = page.text_content("#previewSay")
    page.click("#previewExit")
    REPORT["errors_phone"] = errs
    page.context.close()

    # 3. Relay with no folder limit: the relay check must fail and say what to set
    page, errs = page_for(b, [], unlocked=True, w=1280, h=900, theme="light", mobile=False)
    page.goto(BASE + "system.html")
    page.wait_for_selector("#verdict .dot.bad", timeout=15000)
    REPORT["open_relay_verdict"] = page.text_content("#verdict")
    REPORT["open_relay_msg"] = page.text_content("#checks li.bad span:not(.dot)")
    page.screenshot(path=os.path.join(OUT, "desktop-light.png"), full_page=True)
    REPORT["errors_desktop"] = errs
    page.context.close()

    # 4. The app: the button shows only with Organize on, and opens the map in a sheet
    page, errs = page_for(b, ["pdl/media"], unlocked=True)
    page.goto(BASE + "index.html")
    page.wait_for_timeout(800)
    REPORT["app_btn_hidden_before"] = page.is_hidden("#systemBtn")
    page.click(".organize-toggle .slider")
    page.wait_for_timeout(300)
    REPORT["app_btn_visible_after"] = page.is_visible("#systemBtn")
    page.screenshot(path=os.path.join(OUT, "app-header.png"), clip={"x": 0, "y": 0, "width": 390, "height": 200})
    page.click("#systemBtn")
    frame = page.frame_locator("#systemFrame")
    frame.locator("#verdict .dot.ok").wait_for(timeout=15000)
    REPORT["app_sheet_nodes"] = frame.locator("#canvas [data-node]").count()
    page.screenshot(path=os.path.join(OUT, "app-sheet.png"))
    page.click("#systemClose")
    REPORT["app_sheet_closed"] = not page.is_visible("#systemOverlay")
    page.click(".organize-toggle .slider")
    REPORT["app_btn_hidden_again"] = page.is_hidden("#systemBtn")
    REPORT["errors_app"] = errs
    page.context.close()
    b.close()

pdf = open(os.path.join(OUT, "export.pdf"), "rb").read()
REPORT["pdf_header"] = pdf[:8].decode("latin-1")
REPORT["pdf_pages"] = pdf.count(b"/Type /Page ")
REPORT["pdf_kb"] = len(pdf) // 1024
html = open(os.path.join(OUT, "export.html"), encoding="utf-8").read()
REPORT["html_has_svg_and_data"] = "<svg" in html and "&quot;nodes&quot;" in html
print(json.dumps(REPORT, indent=1))
httpd.shutdown()
