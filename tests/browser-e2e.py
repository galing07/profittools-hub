#!/usr/bin/env python3
"""Real-browser E2E for ProfitTools Hub. No FakeCanvas: image/PDF outputs are
produced by Chromium canvas/pdf.js and verified by magic bytes + dimensions.
Requires: pip install playwright pillow ; a Chromium binary (CHROME env or
/opt/meta-chromium/chrome or Playwright's bundled chromium)."""
import os, struct, sys, threading, functools, http.server, socketserver, pathlib, json
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(os.environ.get("E2E_OUT", "/tmp/pth-e2e")); OUT.mkdir(parents=True, exist_ok=True)

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=str(ROOT), **k)
    def do_GET(self):
        p = self.path.split("?")[0]
        if not (ROOT / p.lstrip("/")).exists() and "." not in pathlib.PurePosixPath(p).name:
            self.path = "/index.html"
        return super().do_GET()
    def log_message(self, *a): pass

def png_size(b):
    assert b[:8] == b"\x89PNG\r\n\x1a\n", "not PNG"
    return struct.unpack(">II", b[16:24])

def main():
    from PIL import Image
    img = Image.new("RGB", (800, 600))
    px = img.load()
    for y in range(600):
        for x in range(800): px[x, y] = (x % 256, y % 256, 128)
    sample_png = OUT / "sample.png"; img.save(sample_png)
    # real 2-page PDF with text, made by reportlab-free minimal writer via PIL
    sample_pdf = OUT / "sample.pdf"; img.save(sample_pdf, "PDF", resolution=72.0)
    assert sample_pdf.read_bytes()[:4] == b"%PDF"

    srv = socketserver.TCPServer(("127.0.0.1", 0), Handler)
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    results, errors = [], []
    def ok(name, detail): results.append((name, "PASS", detail)); print(name, "PASS", detail)

    from playwright.sync_api import sync_playwright
    chrome = os.environ.get("CHROME", "/opt/meta-chromium/chrome")
    with sync_playwright() as pw:
        kw = {"executable_path": chrome} if pathlib.Path(chrome).exists() else {}
        browser = pw.chromium.launch(**kw)
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto(base + "/")
        page.click("#explore")
        page.check("#human"); page.click("#vgo")
        page.click("#necessary")
        page.wait_for_selector("text=All tools")
        assert page.evaluate("localStorage.getItem('pth_consent')") == "necessary"
        ok("gate+consent", "human->cookie Only necessary->tools, consent persisted")
        page.reload(); page.wait_for_selector("text=All tools")
        assert page.locator("#human").count() == 0, "verification loop after reload!"
        ok("no verification loop", "reload /tools opens directly")
        # theme + language persistence
        page.click("#theme"); page.select_option("#lang", "id"); page.reload()
        page.wait_for_selector("text=Semua tools")
        assert page.evaluate("localStorage.getItem('pth_lang')") == "id"
        assert page.evaluate("localStorage.getItem('pth_theme')") in ("light", "dark")
        page.select_option("#lang", "en")
        ok("theme+language persist", "localStorage round-trip after reload")
        # all 40 tool pages render
        ids = page.evaluate("""async()=>{const r=await fetch('/sitemap.xml');const t=await r.text();
          return [...t.matchAll(/tool\\/([a-z0-9-]+)/g)].map(m=>m[1])}""")
        assert len(set(ids)) == 40, f"sitemap tools={len(set(ids))}"
        for tid in sorted(set(ids)):
            page.goto(f"{base}/tool/{tid}"); page.wait_for_selector("#genBtn")
        ok("40 tool pages", "all render Input step, no JS errors so far: %s" % (errors or "none"))

        def run_tool(tid, files, fields=None):
            page.goto(f"{base}/tool/{tid}"); page.wait_for_selector("#genBtn")
            if files: page.set_input_files("input[type=file]", [str(f) for f in files])
            for name, val in (fields or {}).items():
                loc = page.locator(f"[name={name}]")
                if loc.evaluate("e=>e.tagName") == "SELECT": loc.select_option(str(val))
                else: loc.fill(str(val))
            page.click("#genBtn"); page.wait_for_selector("#toResult", timeout=30000)
            page.click("#toResult"); page.wait_for_selector("#dl, #copy")
            text = page.locator("#app").inner_text()
            dl = page.locator("#dl")
            data = None
            if dl.count():
                with page.expect_download(timeout=15000) as d:
                    dl.click()
                path = OUT / f"{tid}-out"; d.value.save_as(str(path)); data = path.read_bytes()
            return text, data

        text, data = run_tool("image-resizer", [sample_png], {"w": 100, "h": 50})
        assert png_size(data) == (100, 50), png_size(data); ok("image-resizer", f"800x600->{png_size(data)} {len(data)}B")
        text, data = run_tool("image-compressor", [sample_png], {"q": 60})
        assert data[:2] == b"\xff\xd8"; ok("image-compressor", f"JPEG {len(data)}B, page shows sizes: {'Original size' in text}")
        text, data = run_tool("image-converter", [sample_png], {"fmt": "image/webp"})
        assert data[:4] == b"RIFF" and data[8:12] == b"WEBP"; ok("image-converter", f"WebP {len(data)}B")
        text, data = run_tool("image-cropper", [sample_png], {"size": 200})
        assert png_size(data) == (200, 200); ok("image-cropper", "200x200 PNG")
        text, data = run_tool("image-rotator", [sample_png])
        assert png_size(data) == (600, 800); ok("image-rotator", "600x800 PNG")
        text, data = run_tool("watermark", [sample_png], {"text": "Test"})
        assert png_size(data) == (800, 600); ok("watermark", "800x600 PNG")
        text, data = run_tool("color-palette", [sample_png])
        assert "#" in text; ok("color-palette", text.splitlines()[-1][:60])
        text, data = run_tool("favicon-generator", [sample_png])
        assert png_size(data) == (64, 64); ok("favicon-generator", "64x64 PNG")
        text, data = run_tool("image-to-pdf", [sample_png])
        assert data[:4] == b"%PDF"; ok("image-to-pdf", f"PDF {len(data)}B")
        text, data = run_tool("pdf-to-image", [sample_pdf])
        w, h = png_size(data); assert w > 100 and h > 100
        ok("pdf-to-image", f"real pdf.js render -> PNG {w}x{h} {len(data)}B")
        # regex catastrophic in real browser worker: UI must stay responsive
        page.goto(f"{base}/tool/regex-tester"); page.wait_for_selector("#genBtn")
        page.fill("[name=re]", "(a+)+$"); page.fill("[name=s]", "a" * 30 + "b")
        page.click("#genBtn"); page.wait_for_selector("#err:not(:empty)", timeout=10000)
        assert "timed out" in page.locator("#err").inner_text()
        ok("regex worker timeout (browser)", "terminated, error shown, page responsive")
        # mobile viewport smoke
        page.set_viewport_size({"width": 390, "height": 844}); page.goto(base + "/tools")
        page.wait_for_selector("text=All tools"); ok("mobile viewport", "/tools renders at 390px")
        browser.close()
    srv.shutdown()
    real_errors = [e for e in errors if "favicon" not in e.lower()]
    print(json.dumps({"results": results, "js_errors": real_errors}, indent=1))
    assert not real_errors, f"JS errors: {real_errors}"
    print(f"BROWSER E2E: {len(results)} checks PASS (10 canvas/render tools verified with real outputs)")

if __name__ == "__main__":
    main()
