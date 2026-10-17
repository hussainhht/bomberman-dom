# Prepared font assets — integration handoff

**Prepared:** 2026-10-16. **Owner:** Bader. **Reviewers:** Hussain (Arabic/nickname/chat)
and Qasim (HUD/logo/timer). **Status:** Assets prepared; game integration and
browser qualification pending. This implements the preparation portion of the
[Approved typography contract](STYLE_GUIDE.md#approved-typography-and-font-delivery),
not its integrated acceptance checks or a new typography decision.

The independent worktree is `/private/tmp/bombing-bad-fonts-2e92372`, detached at
`2e92372e6383d24a730b3f960333869e97454a58`. Nothing under `src/`, existing styles,
package/lockfiles, test suites, or existing shared documents changed. No CSS is
imported into the arena. Fonts remain under OFL 1.1; source originals and full
notices accompany them. Commit/integration is a later handoff.

## Prepared deliverables

| Asset | Version | Face and coverage | Runtime bytes |
| --- | --- | --- | ---: |
| [Noto Sans](../../public/assets/fonts/noto-sans-400-600.woff2) | 2.015 | Normal width, variable weight 400–600; complete upstream 4,515 glyphs / 3,094 mapped Unicode code points | 331,720 |
| [Noto Sans Arabic](../../public/assets/fonts/noto-sans-arabic-400-600.woff2) | 2.012 | Normal width, variable weight 400–600; complete upstream 1,711 glyphs / 1,561 mapped Unicode code points | 112,540 |
| [Black Ops One](../../public/assets/fonts/black-ops-one-400.woff2) | 1.004 | Static regular 400; complete upstream 760 glyphs / 693 mapped code points | 56,020 |
| [DSEG7 Classic](../../public/assets/fonts/dseg7-classic-400.woff2) | 0.46 stable | Static regular 400, unchanged official WOFF2; ASCII timer digits and colon covered | 5,188 |
| **All four fonts** | | Excludes CSS, notices, and HTTP headers | **505,468** |

The two constrained Noto variable files save 101,480 bytes against the measured
separate static 400/600 exports (545,740 versus 444,260 bytes for the Noto pair).
Only the normal-width/normal-style faces are included. The variable files contain
interpolated weights between 400 and 600; the UI contract still calls for 400 and
600. Their CSS declaration precisely covers `font-weight: 400 600`. No italics,
additional width axis, or 100–900 weight range is shipped at runtime.

The [standalone CSS](../../public/assets/fonts/fonts.css) defines only four
`@font-face` rules. Relative font URLs resolve from that CSS file, and every face
uses `font-display: swap` so fallback remains usable during load/failure. No
`local()` lookup, external service, package dependency, global selector, UI event
handler, font-loading wait gate, or application integration is introduced by it.

## Exact sources and notices

All artifacts came directly from official repositories. These are selected,
pinned versions; no assertion that they are the newest release is needed.

| Family | Download source pin | Upstream source recorded by official METADATA.pb | License supplied |
| --- | --- | --- | --- |
| Noto Sans | [google/fonts `8b0a1d0f5983c89bc2b93f1b5fb55f9e252744b5`](https://github.com/google/fonts/tree/8b0a1d0f5983c89bc2b93f1b5fb55f9e252744b5/ofl/notosans) | [notofonts/latin-greek-cyrillic `c4a321e123e4d4ff315f57f4e0adf294fe3a95be`](https://github.com/notofonts/latin-greek-cyrillic/commit/c4a321e123e4d4ff315f57f4e0adf294fe3a95be), NotoSans-v2.015 | [Unmodified OFL.txt](../../assets/source/fonts/noto-sans/OFL.txt), Copyright 2022 The Noto Project Authors |
| Noto Sans Arabic | [google/fonts same pin](https://github.com/google/fonts/tree/8b0a1d0f5983c89bc2b93f1b5fb55f9e252744b5/ofl/notosansarabic) | [notofonts/arabic `6c8320740db19efbb3127c3697b0ee5d0fa62319`](https://github.com/notofonts/arabic/commit/6c8320740db19efbb3127c3697b0ee5d0fa62319), NotoSansArabic-v2.012 | [Unmodified OFL.txt](../../assets/source/fonts/noto-sans-arabic/OFL.txt), Copyright 2022 The Noto Project Authors |
| Black Ops One | [google/fonts `6ce172f74aa355ea43eb964fa4a91570a4d3064d`](https://github.com/google/fonts/tree/6ce172f74aa355ea43eb964fa4a91570a4d3064d/ofl/blackopsone) | [SorkinType/Black-Ops `c955bed3517ad3d8606a8b0105d27538309fb70d`](https://github.com/SorkinType/Black-Ops/commit/c955bed3517ad3d8606a8b0105d27538309fb70d) | [Unmodified OFL.txt](../../assets/source/fonts/black-ops-one/OFL.txt), Copyright 2022 The Black-Ops Project Authors; original FONTLOG retained |
| DSEG7 Classic Regular | [Official stable v0.46 archive](https://github.com/keshikan/DSEG/releases/download/v0.46/fonts-DSEG_v046.zip), [tag revision `a5019e1351dfa7b3c52aa3eff52ffb9c49538719`](https://github.com/keshikan/DSEG/commit/a5019e1351dfa7b3c52aa3eff52ffb9c49538719) | Author repository keshikan/DSEG; selected `DSEG7-Classic/DSEG7Classic-Regular.woff2` | [Unmodified DSEG-LICENSE.txt](../../assets/source/fonts/dseg7-classic/DSEG-LICENSE.txt), Copyright (c) 2017 keshikan, Reserved Font Name “DSEG” |

The [author's DSEG history](https://github.com/keshikan/DSEG#changelog) identifies
v0.40 onward as OFL-era and older 0.1x–0.30 as differently licensed. This package
uses stable 0.46, not the older files or 0.50 beta. The selected DSEG WOFF2 is
byte-identical to the official archive entry, so its reserved family name and
original metadata remain unchanged. The full archive was downloaded temporarily,
hashed, and only the required TTF/WOFF2/license extracted; unrelated faces and
weights are not retained.

The official Black Ops One TTF's embedded name-ID-0 copyright refers to
“PinyonScript” while its bundled OFL identifies “Black-Ops”. Both upstream notices
are retained exactly; this preparation does not silently rewrite inconsistent
upstream metadata. Likewise DSEG's bundled text says 2017 and its embedded full
license notice says 2018; both are retained. The Noto licenses and Black Ops OFL
copies have no declared Reserved Font Names following their copyright statements.
All modified fonts retain their original copyright/license name-table entries.
Full unmodified license texts also accompany each font under `public/assets/fonts/`
so they ship alongside runtime assets.

Exact original URLs, selected file/archive hashes and byte counts live in
[upstream-manifest.json](../../assets/source/fonts/upstream-manifest.json).
Every runtime font's full SHA-256, preparation recipe, version, glyph counts,
weight axes and byte counts live in
[runtime-manifest.json](../../assets/source/fonts/runtime-manifest.json).

## Preparation and reproducible checks

Python 3.13.5, FontTools 4.61.1, Brotli 1.2.0 and HarfBuzz 11.4.5 were used.
The Brotli addition is confined to a disposable temporary Python environment;
no application dependency or lockfile changes are required. Originals are kept
under `assets/source/fonts/<family>/`; WOFF2 exports and full license copies are
under `public/assets/fonts/`.

[prepare.py](../../assets/source/fonts/prepare.py) regenerates into disposable staging,
checks actual FontTools/Brotli versions and matches every reviewed runtime hash
before an optional export to a new external directory. Default operation writes
no reviewed assets or expectations. It pins Noto width to 100 and
restricts weight to 400–600 (default 400), then writes WOFF2. Black Ops One receives
WOFF2 compression only. DSEG is copied unchanged. No glyph subsetting or
Latin/Arabic split is applied to any selected font. This intentionally preserves
all source cmap entries and OpenType layout data, avoiding an assumption that a
hand-picked Arabic Unicode interval contains every shaping dependency.
Supported characters are the actual cmap coverage of these source versions;
other scripts/characters still require the system fallback. This is not a claim
that either Noto file covers all Unicode.

From the worktree root, the actual preparation/check commands were:

```sh
python3 -m venv --system-site-packages /private/tmp/bombing-bad-font-tools-2e92372
/private/tmp/bombing-bad-font-tools-2e92372/bin/python -m pip install 'Brotli==1.2.0'
/private/tmp/bombing-bad-font-tools-2e92372/bin/python assets/source/fonts/prepare.py
/private/tmp/bombing-bad-font-tools-2e92372/bin/python assets/source/fonts/verify.py
```

FontTools 4.61.1 and `hb-shape` 11.4.5 were already installed; a clean verification
machine must supply those tooling versions in its own temporary environment.
[fetch-upstream.py](../../assets/source/fonts/fetch-upstream.py) is an optional
networked verification of the downloads; it uses verified-TLS curl and the exact
reviewed source manifest. It verifies the DSEG archive before opening it, stages
and validates the complete original set, and optionally exports to a new external
directory. It never rewrites the reviewed originals or manifest. Missing, altered
or incomplete expectation manifests fail closed; the two reviewed manifest
SHA-256 pins are recorded in `preparation_common.py`. A deliberate asset/manifest
revision therefore requires a separate explicit review of both the new expectations
and their pins; there is no automatic manifest-update/bootstrap mode. Offline
preparation and verification read the preserved originals.

[verification.json](../../assets/source/fonts/verification.json) preserves the original
preparation evidence. The hardened verifier now enforces exact sampled 400/600
positions and allows one-unit roundoff only at 500; its independent report and
positive/fault regressions are in the
[script-hardening evidence](../../assets/source/fonts/hardening-evidence/HARDENING.md).
Default verification writes no report; `--report NEW_PATH` explicitly creates a
new report and refuses to overwrite an existing file. The evidence records:

- Original/runtime SHA-256 and byte counts match manifests; a repeated export
  reproduces all four runtime hashes.
- All original glyph order/cmap entries and copyright/license name entries survive.
  Arabic retains GSUB, GPOS, GDEF and the source script/feature lists, including
  contextual joining and required-ligature features.
- Twenty-four HarfBuzz comparisons cover Arabic joining, names, vowel marks,
  lam-alef forms, Arabic digits, Persian/Urdu examples and ZWJ/ZWNJ at 400/500/600.
  The exported WOFF2 is decoded to temporary TTF because this `hb-shape` binary
  cannot directly load WOFF2. Glyph IDs and clusters match source shaping in all
  cases. Required weights 400/600 match all tested positions exactly; intermediate
  500 shows at most one font-unit rounding difference after axis restriction.
  These are shaping-engine checks, not proof of browser appearance or bidi layout.
- DSEG contains all ASCII `MM:SS` characters. Every digit advances 816 font units;
  the colon has one fixed advance. The same five-character string shape therefore
  keeps stable advance across the valid timer range, independent of digit values.
- All four runtime license texts are byte-identical to the preserved originals.

## Standalone specimen and actual verification limits

Run from the isolated worktree root:

```sh
python3 -m http.server 5189 --bind 127.0.0.1
```

Open `http://127.0.0.1:5189/assets/source/fonts/specimen.html` locally. The
[specimen](../../assets/source/fonts/specimen.html) uses ordinary DOM text outside
the game, with a large heading, 400/600 Latin/Arabic text, diacritics, isolated
mixed-direction names/chat, ASCII code/timers, a native text field, body-size
comparisons, and a system-fallback comparison toggle. The fallback toggle changes
the chosen stack only; it does not simulate a failed/slow network. Its load-evidence
panel reports font-face status and same-origin Resource Timing after loading.
It has no game imports, Rel3c state, simulation, canvas, or WebGL.

A loopback GET returned HTTP 200 for the specimen. CSS, font, and license URLs
were checked for successful delivery, response bytes, MIME types and same-origin
paths; see [HTTP evidence](../../assets/source/fonts/http-verification.json).
This session's browser runtime reported no available browser backends; no Chrome
or Firefox visual inspection, screenshot, cold-load metric, failed-font behavior,
or Font Loading API result is claimed. File sizes above are on-disk payload
sizes, not observed browser network/decoded-memory costs. Application test/check/
build suites were not rerun because this isolated asset task changes no application
code or dependency; focused artifact/hash/table/shaping/link/whitespace checks ran.

## Integration and reviewer handoff

Bader can integrate `public/assets/fonts/` later with one application stylesheet
link/import and explicit body/heading/timer stacks. Keep the specimen and font
preparation outside the production application. Use normal body weights 400/600,
static heading/timer 400, and no synthetic italic/bold where a face was not supplied.
Use `"Noto Sans", "Noto Sans Arabic", system-ui, sans-serif` for body text;
keep Arabic headings in that body stack and Black Ops One for fixed large Latin
headings. Use `"DSEG7-Classic", monospace` only for the timer's isolated LTR ASCII
run, with labels in the body stack. No text reversal or per-frame measurement.

Before closing the Approved typography task:

1. Bader reviews the exact source/license record, imports and font role mapping,
   then measures font loading/fallback and layout in the actual live/replay views.
   Update the shared ASSETS/checklist/index only in that coordinated integration.
2. Hussain checks maximum permitted Arabic/Latin/mixed nicknames, Arabic chat with
   marks, browser shaping/bidi, native input/IME and failed/slow-font usability.
3. Qasim checks HUD/logo consistency, digit legibility, stable `05:00`→`00:00`
   geometry and visibility alongside actual map/equipment/hazard samples.
4. Verify Chrome and Firefox at FHD/reference/minimum scales, actual browser
   zoom/DPR, four crowded player names, chat/input/focus and resize. Profile
   layout/paint/frame intervals/resource growth with four-player gameplay and
   replay; font completion must not gate admission, input, countdown or server start.

Actual arena/HUD fit, mixed hazards, production label packing, zoom/DPR,
integrated fallback, four-player performance and full-game qualification remain
open. Downloading or shaping-checking fonts does not complete those checks.

## Preparation-script review corrections

Independent preparation review found three low-severity tooling issues, with no
runtime-font/CSS blocker. The local correction enforces actual preparation tool
versions before writes; verifies staged regeneration against immutable reviewed
expectations; verifies the archive and complete staged fetch set before optional
export; and requires exact sampled 400/600 positioning while retaining the one-unit
allowance only at 500. Safety checks use explicit exceptions and remain active
under optimized Python. The default recipes verify without publishing; optional
`--output-dir NEW_EXTERNAL_DIRECTORY` exports only fully checked results, never
replacing this bundle.

All 25 protected artifacts (runtime WOFF2/CSS/notices, originals, manifests and
specimen) remain byte-identical to the reviewed baseline. Eighteen positive/fault
regressions and a real pinned upstream refetch ran in disposable copies; see the
[re-review handoff](../../assets/source/fonts/hardening-evidence/HARDENING.md) for
commands, logs, before/after hashes and limitations. Existing static specimen
browser testing remains a separate concurrent task; these script checks add no
browser or integrated-game qualification.

## Isolated fixture integration follow-up — 2026-10-16

The original preparation record above remains historical. Its hardened scripts,
originals, manifests, CSS and notices were copied without regeneration into the
separate font-integration worktree at the same base revision. That worktree links
the standalone CSS once and applies the approved roles to the committed fixture.
See [FONT_INTEGRATION.md](../technical/FONT_INTEGRATION.md) for changes, opt-in
fixed timer samples, actual component browser checks and remaining acceptance.
This does not modify the font-preparation or character worktrees.

## Combined arena follow-up — 2026-10-16

The current arena branch now uses this preserved font bundle alongside Walter
v1–v4, with a separate optional fixed typography sample. Runtime fonts, CSS,
notices, originals and reviewed manifests retain their hashes. The historical
preparation/isolated records above remain source-specific. See
[combined validation](../technical/FONT_INTEGRATION.md#combined-arena-validation--2026-10-16)
for current input/loading/layout/lifecycle results and pending acceptance.
Historical raw hardening logs are local ignored evidence; their compact
[manifest](../../assets/source/fonts/hardening-evidence/RAW_LOGS.json) accompanies
the portable structured results without changing global ignore rules.
