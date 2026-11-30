# Development UI checks

**Historical record.** These checks describe the alternate entry and movement
preview from October 2026. Both retired in the Classic consolidation.
[Current routing](ARCHITECTURE.md#approved-single-classic-client)

**2026-10-30 style update:** Every image/control frame follows the
[smooth generated chibi direction](../art/STYLE_GUIDE.md#approved-smooth-art-direction-for-every-asset--2026-10-30).
Repeat visual checks with matching smooth artwork and antialiased sampling;
earlier pixel/isometric sample checks are not replacement-art qualification.

**2026-10-29 visual direction:** Bader selected
[top-down presentation](../art/STYLE_GUIDE.md#approved-top-down-presentation--2026-10-29).
The dated checks below cover their recorded scene/art workload, not the pending
top-down migration. Repeat applicable composition/input and browser checks after
the new view and directional assets are integrated.

**Updated:** 2026-10-27. **Scope:** User-requested entry, lobby, chat and movement
preview presentation. This records implementation/checks, not new gameplay or
artwork approval. Final assets and full game qualification remain pending.

The entry screen now presents nickname entry, Quick play, private creation and
code joining alongside the existing Los Pollos art sample. Connect remains an
explicit recovery action. The lobby groups the room code, scene, four player
slots, host settings and room chat; the phase message and Leave stay below them.
The title follows the actual room phase, and disconnected/finished sessions
have an explanatory panel. The development badge is shown only by Vite's
development build.

The shared shell fits a 1280 × 720 composition into the available viewport,
uniformly scales its text/controls through CSS container units and caps the
display at 2×. At a 1064 × 616 browser viewport, the 20-pixel outer padding leaves
the target 1024 × 576 stage. Below the supported-size target, a readable resize
suggestion sits outside the stage. Portrait nickname forms stack and scroll;
active rooms keep the entire stage. Names/chat inputs and message text start at
18 design pixels. Long roster names have the complete name in a title attribute;
scene name labels retain the full text. The selected font families use system
fallbacks until the approved font files are prepared.

The movement preview fits all map cells into its panel, preserves logical axes
and keyed DOM nodes, and displays a readable time remaining. Detailed coordinates
sit in a disclosure panel. Frequent tick updates no longer announce themselves
as a live status. This remains a movement-only preview, with an explicit notice
that bombs/combat are unavailable. Transport, map-generation and timing rules
are unchanged.

The browser check also found and fixed an existing scene cleanup error:
`cancelAnimationFrame` must be called through its browser receiver, rather than
as a method of the scene clock's options object. Countdown-to-match cleanup now
passes the real browser check without `Illegal invocation` errors.

## Evidence

Windows, Node 22.19.0/npm 10.9.3, Google Chrome 155.0.8059.85, headless browser
automation against the running Vite development server at `127.0.0.1:5173` and
its existing Node/WebSocket backend. This does not qualify the selected Node 24
runtime. Existing external Playwright installation was used; no project runtime
or test dependency was added.

- `npm run check`, `npm test` (501 passed), `npm run build`, and
  `git diff --check` passed.
- Entry/lobby screenshots and geometry checks passed at browser viewports
  1920 × 1080, 1440 × 900, 1366 × 650, 1280 × 720 and 1064 × 616. No horizontal
  overflow, internal entry-form scrolling or overlapping chat composer/footer.
- A 390 × 844 portrait entry retained an 18-pixel nickname input without
  horizontal overflow. Small-screen gameplay readability remains unqualified.
- Four independent clients exercised private creation, joining by code, host
  map/visibility controls, code copying, roster updates, mixed Arabic/Latin chat
  and literal markup, keyboard lobby movement, chat input isolation and Escape
  focus return. Countdown entered the movement preview; its full board fitted
  the large, short-window and minimum-stage cases. Movement, diagnostics, Leave,
  preserved drafts, manual connection and fresh Quick play worked. No page
  errors remained. Reduced-motion CSS was also exercised in the match view;
  a full reduced-motion transit review is still pending.
- Local screenshots/geometry reports are under ignored `test-results/`.
  They are review artifacts, not committed runtime assets.

The maintained [browser acceptance script](../../tests/browser/multiplayer.ts)
now checks stage/chat geometry and four-player scene cleanup with page-error
collection. It creates isolated private rooms so running it does not depend on
the contents of an existing developer's public lobby. The updated script passed
all 12 checks with five Chrome clients. Use the existing
`npm run test:browser` with an independently available Playwright/browser setup;
its `BROWSER_AUTOMATION_MODULE`, `BROWSER_TEST_ORIGIN` and `--browser=chrome`
options remain supported. See the script for its defaults.

Firefox launch was blocked by automatic approval review with no further reason;
Firefox visual/interaction checks were not completed. Chrome visual inspection
does not establish 60 FPS/no-frame-drop performance, cross-machine play, final
font/artwork approval, complete combat, replay or full game acceptance.
