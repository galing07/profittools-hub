# ProfitTools Hub — Language Fix (2026-12-31)

## Root cause (why some languages did not change)
1. Only English + Bahasa Indonesia had a built-in dictionary; the other 18
   relied on Google Translate, but the widget was driven 800ms after
   applyLang() and BEFORE route() re-rendered the page, so the fresh
   English DOM was never translated.
2. The googtrans cookie was never set, so the widget did not know the
   target language on load/reload.
3. Switching back to English/Indonesia never cleared Google Translate,
   leaving mixed-language pages.
4. Many hardcoded English strings (nav About/Privacy, footer, Related
   tools, drag-and-drop, progress, toasts, category/tool names, field
   labels) had no Indonesian translation at all.

## Fix
- Route renders first, then language is applied; GT is re-driven after
  every route render (dynamic content included), with polling until the
  widget combo exists.
- googtrans=/en/<lang> cookie set before widget load and on every change.
- Switching to English/Indonesia after a GT language clears the cookie
  and reloads cleanly (same proven pattern as CreatorKit Browser).
- Full Indonesian dictionary: all UI strings, categories, all 40 tool
  names/descriptions and every field label (verified 0 missing).
- Header/footer wired with data-i; brand + language selector marked
  notranslate; GT banner/tooltip CSS suppression; CSP widened for GT
  assets (www.gstatic.com, translate.google.com connect).
- Sample/placeholder text stays English per Sabira's rule.

## Tests
- Existing unit suite: 30/30 PASS.
- Dictionary coverage check: ID missing = [] for all tool metadata.
- 20 languages present: en id es pt fr de it nl ru ar hi bn ur tr vi th
  ja ko zh-CN ms. Arabic/Urdu RTL.
- Live GT translation itself must be verified in a real browser after
  publish (sandbox browser cannot reach the local test server): select
  e.g. Español/Arabic/Japanese on the live site, hero + button + tool
  cards must change; then back to Indonesia/English must restore cleanly.
