# Regression verification — 22 Dec 2026

Baseline public `main`: `5acb2856eb158f2b81d50d30696db9e23a0a5de9` (cloned with `git clone --depth=1 https://github.com/Ifem1/sako.git`, confirmed HEAD). The final documentation correction includes `SECURITY.md` and `USDC.md`. No runtime code or historical evidence changed in this review.

## Fresh checks of exact baseline

| Check | Reproduction | Observed result |
|---|---|---|
| Dependency install | `npm ci` | 76 installed; exit 0 |
| JS including actual Testnet read tests | `SAKO_TESTNET_READ=1 npm test` | 104 passed, zero failed, skipped or cancelled; 7.4s |
| Production JS bundles | `npm run build` | Three bundles built (live, protected, workspace shell); exit 0 |
| Production npm advisory audit | `npm audit --omit=dev --audit-level=high` | Found 0 vulnerabilities, exit 0; advisory database scope only |
| Protected XLM | `node scripts/verify-protected-evidence.mjs` | 17 pass, 0 fail, 0 unavailable |
| Official Circle Testnet USDC | `node scripts/verify-protected-evidence.mjs evidence/official-usdc-testnet.json --official-usdc` | 19 pass, 0 fail, 0 unavailable |
| SDK lifecycle receipts | `for j in evidence/sdk-lifecycle-testnet/*.jsonl; do node examples/verify-sdk-lifecycle-testnet.mjs "$j" || exit; done` | Three cases (8 + 7 + 8 signed contract receipts = 23) independently verified; live state and journal balance arithmetic passed |
| Production headers | `curl -fsSIL https://sako-group-orders.vercel.app/judge` | HTTP 200, restrictive CSP limited to official Testnet origins, HSTS, no-referrer, nosniff, permissions policy, SAMEORIGIN |

## Exact baseline GitHub CI

[Passing workflow run 50904424639](https://github.com/Ifem1/sako/actions/runs/50904424639), verified job logs through GitHub API. This is genuine baseline CI; it does not represent newly executed Rust tests inside the present cloud worker, which has no cargo/rustup installed.

- frontend: 102 pass / 2 read gates skipped / 0 fail; build and production audit succeeded.
- soroban: V2: 11 pass / 1 ignored / 0 fail; V2 WASM hash matched. Historical V1 compatibility test: 1 pass / 0 fail. V1 historical WASM build succeeded.
- soroban_usdc: V3: 17 pass / 1 ignored / 0 fail; V3 WASM hash matched.
- Total CI Rust unit tests: **29 passed**, 2 intentionally ignored archival fixtures (covered by separate local executed-WASM evidence, not double-counted). No Rust failures.

## Repository cleanup

119 tracked files inspected. Pattern searches for secret keys/tokens, outside reviewers/founders/projects, AI/private development discussions, temporary build output/debug archives returned no matching tracked paths. This is a bounded text/path review, not a guarantee against every secret. Two genuine contradictory claims in `SECURITY.md` and `USDC.md` were corrected to describe implemented V3 storage-only recovery, controlled/pinned-WASM local verification, and absence of actual on-chain archived-entry restoration. README and SUBMISSION technical claims reviewed; both correctly distinguish simulations, historical proof, fresh Testnet transactions, and limits. The retained `USDC_PREVIEW.md` is a single redirect to the current USDC guide rather than a competing outdated guide. No code or substantive evidence deleted. The final recording is documented separately, including its actual source and evidence timeline.

## Limitations

No new hosted financial transaction was performed for regression review; separate transaction agents cover those journeys. Results are tied to the exact inspected baseline. Production smoke checks and browser attempts are recorded separately below when complete.

## Hosted checks executed on 22 Dec

Direct GET to all 13 public routes returned 200 and text/html: `/`, `/get-started`, `/orders`, `/create`, `/order`, `/protected`, `/supplier`, `/my-wallet`, `/refunds`, `/history`, `/settings`, `/help`, `/judge`. A genuine interactive managed Chrome desktop session independently loaded each, read its visible page title/heading and DOM width: **13/13**, width 1363 CSS px, document widths 1348–1363; no horizontal overflow. Chrome dev console captured repeated browser-internal “Error sending browser metadata to extension” messages; no app-origin error appeared, but this is not a full network or uncaught error trace.

- Judge `Try the wallet-free demo` opened the labeled simulation. `Add demo credits` (125) changed group progress 2,100/5,000 → 2,225/5,000 and personal 50/500 → 175/500; amount outstanding 450 → 325.
- Judge XLM payout link opened order `CB3NVPIBA6AFL5APS35RBNJZQVLGC6CHSYRRIHDEEVL2VMHM6SN252WZ`: `PAID TO SUPPLIER`, 10/10 funding, 10/10 approval, verified against live Stellar Testnet.
- Judge XLM refund link opened `CDLJCJDIY4SBFVG6ONUYH7JWCDRXC2USPAJMDIS74F6QZN32QPE6LNSX`: `ALL CONTRIBUTIONS REFUNDED`, 5/5 funding, 0/5 approval, verified against live Stellar Testnet.
- Judge official Circle USDC payout link opened `CDOZAJPTI6YNL7CAVEWUOIPKBQTY5QFW6JMQ55TDHOR7POPORETGEFGC`: `PAID TO SUPPLIER`, 1/1 funding, 1/1 approval, verified against live Stellar Testnet.
- Judge official Circle USDC refund link opened `CBGHW5JA2O3QK3OQN6KFMTM3LR4WENPVFXNUS5QBIMQYH3GZP4BWHGBZ`: `ALL CONTRIBUTIONS REFUNDED`, 0.5/0.5 funding, 0/0.5 approval, “Every recorded contribution has been claimed. No further refund is available.” Verified against live Stellar Testnet.
- These are fresh hosted browser reads of genuine historical orders, **not** claims of fresh hosted signing or end-to-end lifecycle.

Fresh Firefox 153.0 actual hosted smoke: **39/39 route-width checks** (13 routes × 360/768/1440 CSS px) rendered nonempty page text with the correct page titles and headings, zero horizontal overflow, no Playwright page errors and no failed requests. HTTP status was 200 for 16 direct responses and 304 for 23 valid revalidations of cached content. Results file: [final-firefox-smoke.json](final-firefox-smoke.json) (reproduced via `smoke-trust.cjs` from the standalone Firefox profile). Two missing hrefs on the shared home/routes are hidden receipt placeholders (`#samplePayout`, `#receipt`) and not visible dead links. The narrow judge screenshot revealed flush viewport edges with no outer gutter; content itself is readable and not horizontally clipped. No new multi-width standalone Chromium or WebKit run: system Chromium wrapper points to missing binary; official Playwright Chromium/Chrome headless shell downloads returned HTTP 403. Managed Chrome desktop succeeded above. Firefox required writable HOME/XDG and import of the platform's configured public CA into an isolated disposable NSS trust profile (no TLS validation bypass). Prior 78 Chromium + Firefox width checks are historical, independently separate results.

The Firefox smoke runner uses only a disposable test profile and public hosted routes, no wallet or signatures. In this managed cloud runner the public root configured at `SSL_CERT_FILE` was imported into that isolated NSS trust store before launch. HTTPS certificate validation remained enabled.

Portable runner: [`hosted-smoke.cjs`](../scripts/hosted-smoke.cjs) (same check logic, syntax checked, environment-neutral path options) and sanitized public result [final-firefox-smoke.json](final-firefox-smoke.json). With browser dependencies and Playwright already installed, run `node hosted-smoke.cjs firefox` from a scratch directory. On the managed test worker only, an existing trust-root file can be imported into a dedicated Firefox profile; set `TEST_PROFILE`, `BROWSER_EXECUTABLE`, writable `HOME` and `XDG_RUNTIME_DIR` appropriately. Do not use a personal browser profile. A cached HTTP 304 counts only if content actually renders with no page errors/overflow/failed requests. No additional functional code regressions were found within these fresh tests. No comprehensive security-audit or complete accessibility certification is claimed.
