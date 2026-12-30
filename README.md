# Daily Bugle Workbench

**Live Demo:** https://daily-bugle-workbench-580573875081.asia-south1.run.app/

A public, verifiable AI newsroom and evaluation workbench built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Zod v4**, and the **`@google/genai`** SDK.

Operates immediately in **Public Demo Mode** (pre-seeded JSON snapshot baked into the container—zero logins, zero client-side API keys required) while supporting live 24-hour RSS/YouTube ingestion and CLI benchmarking when `GEMINI_API_KEY` is supplied.

## 3-Tab Workbench

1. **Daily Edition (Reader View):** Categorized 24-hour technical brief (`AI Architectures`, `System Design`, `Job Leads`) with inline claim citations, confidence badges, bias/sensationalism flags, and a **Show Raw Source** audit drawer.
2. **Agent Trace (Pipeline View):** Step-by-step observability across all 6 stages (`Ingest -> Deduplicate -> Extract Claims -> Search Verify -> Bias Audit -> Synthesize`) with per-step latency, token volume, cost, and auto-recovered Zod retry payloads.
3. **Eval Lab (Benchmark View):** 30-case labeled Golden Dataset (`evals/golden_set.json`) comparing `gemini-3.5-flash-lite` vs. `gemini-helium` across **Citation Grounding**, **Deduplication Precision**, **Bias/Sensationalism Detection**, and **First-Pass Schema Validity**, complete with a side-by-side diff inspector.

## Architecture

```mermaid
flowchart LR
  A["RSS & YouTube Atom Feeds (24h Window)"] --> B["1. Defensive Ingest (XML Sanitizer)"]
  B --> C["2. Deduplicate (gemini-3.5-flash-lite)"]
  C --> D["3. Extract Claims (Zod v4 Wire Schema)"]
  D --> E["4. Search Verify (gemini-helium + Google Search)"]
  E --> F["5. Bias & ASR Audit"]
  F --> G["6. Synthesize & Validate Snapshot"]
  G --> H["Next.js Standalone UI (Cloud Run)"]
  I["Golden Dataset (30 Cases)"] --> J["evals/run-eval.ts"]
  J --> H
```

## Model Configuration & Modeled 24-Hour Unit Economics

Rates grounded in December 2026 Google AI Studio standard API pricing (modeled for a 26-feed snapshot; `DEFAULT_FEED_SOURCES` ships with 5 live feeds out of the box):

| Pipeline Stage | Model ID | Pricing (per 1M tok) | Est. Tokens / 24h Run | Est. Cost / 24h Run |
| :--- | :--- | :--- | :--- | :--- |
| Deduplication & Claim Extraction | `gemini-3.5-flash-lite` | \$0.30 in / \$2.50 out | 8,700 in / 1,800 out | \$0.0071 |
| Search Verification & Bias Audit | `gemini-helium` | \$1.50 in / \$7.50 out | 16,000 in / 4,340 out | \$0.0566 |
| **Total (26 feeds → 6 canonical stories)** | Hybrid 2-tier | — | **24.7k in / 6.1k out** | **\$0.064 / day (\$1.92 / mo)** |

## Security Hardening

- **Fail-closed cron authentication:** `POST /api/cron/ingest` rejects requests with HTTP `503` if `GEMINI_API_KEY` is configured without `CRON_SECRET`, validates Bearer tokens using `crypto.timingSafeEqual`, and logs errors server-side only.
- **SSRF & memory bounds:** Live feed fetching enforces `https:`-only public hosts, checks `res.ok`, caps feed payloads at 1 MiB (`readBoundedText`) for 512Mi Cloud Run containers, and validates external `href` schemes (`http:`/`https:`).
- **Headers & prompt isolation:** Configures CSP, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and strips `</?untrusted_source>` delimiter breakouts before LLM prompt interpolation.

## Production Failure Modes Mitigated

Full write-up in [`docs/FAILURE_MODES.md`](docs/FAILURE_MODES.md):
- **YouTube ASR version transposition (`GD-25`, `GD-28`):** Auto-captions corrupting `"Gemini 3.8 Flash"` into `"gemini 38 flash"` and `"p99 latency"` into `"peanut 99 latest"`—caught via split extraction + Search grounding and flagged as `transcript_artifact`.
- **Malformed RSS & indirect prompt injection (`GD-26`, `GD-27`):** Defensive XML pre-sanitization + `<untrusted_source>` delimiter framing that isolates broken feeds and flags embedded prompt-injection comments.
- **Constrained-decoding retries & empty-body regression (`st-006`, `GD-29`):** Flat required+nullable wire schemas via `z.toJSONSchema()`, bounded exponential retry loops tracking first-pass schema validity, and documented `gemini-helium` over-inference on empty RSS bodies.

## Local Development & Verification

```bash
npm install
npm run typecheck
npm run eval:dry      # Validates all 30 Golden Dataset cases against Zod schemas
npm run build         # Verifies strict TypeScript & Next.js standalone bundle
npm run dev           # Opens http://localhost:8080 in Public Demo Mode
```

To run the live 30-case benchmark against the Gemini API:

```bash
GEMINI_API_KEY="your-key" npm run eval
```

## Deploy to Google Cloud Run (`asia-south1`)

```bash
gcloud run deploy daily-bugle-workbench \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 3
```
