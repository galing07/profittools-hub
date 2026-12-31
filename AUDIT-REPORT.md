# ProfitTools Hub — Master Upgrade Audit Report
Date: 2026-12-31

## Fixed
- Validation: negative/zero/divide-by-zero, ROI initial 0, discount/tax ranges, URL/text/number bounds on all tools.
- CSV parser: quoted commas, escaped quotes, multiline quoted fields, BOM, unique headers, row-width errors.
- PDF: magic-byte + size validation, split range validation, corrupted/password error, merge min 2 files.
- Image: 15 MB / 12000px / 50 MP limits, decode + canvas failure handling, before/after sizes + % change + larger-result warning, before/after preview + slider, image-to-PDF converts WebP/GIF/BMP via canvas.
- JWT: prominent warning decoding != signature verification, expiry shown.
- UX: drag-and-drop + keyboard browse, progress stages, toast success/error, Reset, distinct Preview vs Result, recent-results history (tool/time/size only, local), accessibility focus/labels/aria-live, responsive.
- Performance/memory: lazy PDF libs, pdf.js worker, Object URLs revoked after download/reset, file limits.
- Security/privacy: CSP + HSTS + Permissions-Policy + COOP + nosniff/referrer/frame headers; consent stored, no ads/analytics currently loaded (privacy text corrected to actual implementation), Cookie settings to change choice; files never uploaded.
- SEO: canonical/OG updated per route, sitemap/robots/JSON-LD retained.

## Real-sample tests (input nyata -> output nyata, expected verifiable)
Command: `node tests/run-tests.mjs` — **40/40 tools PASS** plus 11 invalid-input rejections.
Examples: loan $10,000/0%/1y -> $833.33/mo; ROI 5000->7500 -> 50.00%; Base64 hello -> aGVsbG8=; SHA-256 hello -> 2cf24dba...9824; CSV quoted comma+multiline -> exact JSON values; merge 2+1 page PDFs -> verified 3 pages; split page 2 -> verified 1 page; rotate -> verified 90°; image-to-PDF from real 1x1 PNG -> PDF blob.
Full output: test-output.txt in package root.

## Honest limits
- Image canvas rendering and PDF-to-image rendering require a real browser canvas/pdf.js worker; automated tests use a canvas stub for image tools and validation-path test for pdf-to-image. Live browser verification still required after publish.
- Human verification is still a checkbox until a Turnstile widget for profittools-hub.vercel.app is created (site key in code + secret in Vercel by Sabira).
- No Adsterra codes for this domain yet; ad slots collapse, nothing fake shown.
- PDF-to-image renders first page (stated in output with total pages).
