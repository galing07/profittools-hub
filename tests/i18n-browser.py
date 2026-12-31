#!/usr/bin/env python3
"""Real-browser language test: every one of the 20 languages must visibly
change landing, tools list, tool form and result labels from native
dictionaries, with zero requests to Google Translate."""
import http.server, json, os, pathlib, re, socketserver, threading
ROOT = pathlib.Path(__file__).resolve().parent.parent
LANGS = ['en','id','es','pt','fr','de','it','nl','ru','ar','hi','bn','ur','tr','vi','th','ja','ko','zh-CN','ms']

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT), **k)
    def do_GET(self):
        p = self.path.split("?")[0]
        if not (ROOT / p.lstrip("/")).exists() and "." not in pathlib.PurePosixPath(p).name:
            self.path = "/index.html"
        return super().do_GET()
    def log_message(self, *a): pass

def main():
    srv = socketserver.TCPServer(("127.0.0.1", 0), Handler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    from playwright.sync_api import sync_playwright
    chrome = os.environ.get("CHROME", "/opt/meta-chromium/chrome")
    requests, errors, results = [], [], []
    with sync_playwright() as pw:
        kw = {"executable_path": chrome} if pathlib.Path(chrome).exists() else {}
        browser = pw.chromium.launch(**kw)
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        # Serve the site through request interception so sandboxed Chromium
        # (which cannot reach 127.0.0.1) still renders the real files.
        import mimetypes, urllib.parse
        def fulfill(route):
            path = urllib.parse.urlparse(route.request.url).path
            f = ROOT / path.lstrip("/")
            if not f.is_file():
                f = ROOT / "index.html"
            route.fulfill(status=200, content_type=mimetypes.guess_type(str(f))[0] or "text/html",
                          body=f.read_bytes())
        page.route("**/*", fulfill)
        page.on("request", lambda r: requests.append(r.url))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base + "/")
        page.wait_for_selector("#explore")
        # pass gate once (English), consent Only necessary
        page.click("#explore"); page.check("#human"); page.click("#vgo"); page.click("#necessary")
        page.wait_for_selector("text=All tools")
        for code in LANGS:
            page.goto(base + "/")
            page.wait_for_selector("#explore")
            page.select_option("#lang", code)
            page.wait_for_function(
                "c => window.PTH_I18N && window.PTH_I18N[c] && document.querySelector('#explore').textContent.includes(window.PTH_I18N[c]['Explore All Tools'])",
                arg=code, timeout=10000)
            hero = page.locator("h1").inner_text()
            explore = page.locator("#explore").inner_text()
            direction = page.evaluate("document.documentElement.dir")
            assert direction == ("rtl" if code in ("ar", "ur") else "ltr"), (code, direction)
            if code != "en":
                assert "Explore All Tools" not in explore, (code, explore)
                assert "Tools that help you" not in hero, (code, hero)
            # tools list card + tool form + result in this language
            page.goto(base + "/tools")
            page.wait_for_function(
                "c => document.body.innerText.includes(window.PTH_I18N[c]['Loan Calculator'])",
                arg=code, timeout=10000)
            page.goto(base + "/tool/loan-calculator")
            page.wait_for_selector("#genBtn")
            body = page.locator("#app").inner_text()
            expected_label = page.evaluate("c => window.PTH_I18N[c]['Loan amount']", code)
            assert expected_label in body, (code, expected_label)
            page.click("#genBtn"); page.wait_for_selector("#toResult", timeout=10000)
            result = page.locator("#app").inner_text()
            first = re.split(r'[:：]', page.evaluate(
                "c => window.PTH_I18N[c]['Monthly payment: {0}\\nTotal paid: {1}\\nTotal interest: {2}']", code))[0]
            assert first in result, (code, first, result[:200])
            if code != "en":
                assert "Monthly payment" not in result, (code, result[:200])
            results.append(code)
            print(code, "PASS", "| explore:", explore.strip()[:40], "| result label:", first)
        # persistence: last language (ms) survives reload without re-selecting
        page.goto(base + "/"); page.wait_for_selector("#explore")
        page.wait_for_function("() => document.querySelector('#explore').textContent.includes(window.PTH_I18N['ms']['Explore All Tools'])", timeout=10000)
        print("persistence PASS | ms survives reload")
        # sample placeholders stay English in every language (Sabira rule)
        page.select_option("#lang", "id")
        page.goto(base + "/tool/meta-tags"); page.wait_for_selector("#genBtn")
        ph = page.locator("[name=title]").get_attribute("placeholder")
        assert ph == "Best Coffee Beans 2026", ph
        print("placeholder PASS | sample placeholder stays English in id")
        browser.close()
    srv.shutdown()
    gt = [u for u in requests if "translate.google" in u or "translate.googleapis" in u]
    assert not gt, f"Google Translate requests: {gt}"
    assert not errors, f"JS errors: {errors}"
    print(json.dumps({"languages_passed": results, "google_translate_requests": 0, "js_errors": []}))
    print(f"I18N BROWSER: {len(results)}/20 languages PASS, 0 Google Translate requests")

if __name__ == "__main__":
    main()
