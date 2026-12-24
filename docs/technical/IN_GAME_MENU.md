# In-game menu and multiplayer pause

The Classic Client keeps the arena and room connection active under the local
Escape menu. Resume Game or Escape closes it. Escape in Settings, Help,
or Leave Match returns to the parent. Leave Match asks for confirmation and uses
the existing room departure path, including the forfeiture, bomb retention and
outcome rules. The local menu keeps the match running and players remain vulnerable.

## Keyboard and settings

Key capture handles its own cancellation and ignores browser and OS shortcut
combinations. Focused chat closes first on Escape and keeps its draft. Escape
then navigates the arena menu. Chat shortcuts and gameplay run only in their
permitted contexts. Changing context releases held movement through the normal
stop intent. Movement and bomb placement require fresh presses on return.

Settings uses the versioned `bombing-bad:player-settings` localStorage record.
Missing, unreadable, or invalid preferences recover to usable defaults. Movement
has primary and secondary bindings, defaulting to WASD and arrows. Bomb and chat
default to Space and T, and the Bad Blood ability to E. The input controller, hints, and instructions share these
bindings. Settings rejects conflicts, reserves Escape, and can reset bindings.
Movement and bomb bindings accept letters, digits, arrow keys, and Space.
Chat accepts letters and digits so arrows and Space can navigate controls.
Display controls show or hide hints, chat previews, and FPS and enable reduced
motion.

## Session and simulation lifecycle

The server owns vote eligibility, the requester's automatic acceptance, and the
vote result. A decline or expiry leaves combat running. A membership or
elimination change invalidates an open vote. Unanimous approval freezes the
current match at an authoritative boundary, clears movement, and blocks new
movement and bomb requests. Pending gameplay remains on the logical clock.
The same session continues handling chat, heartbeats, departures, and outcomes.
The development-only second keyboard seat has its own socket and eligible vote.

Any connected living participant can start the synchronized resume countdown.
The maximum pause duration also starts that countdown. Only the server resumes
gameplay. It drops paused elapsed time before scheduling further combat steps.
The browser can estimate the display deadline from server time and waits for the
server's next phase or outcome. A forfeiture can finish the match during a freeze.

| Policy | Initial server setting |
| --- | --- |
| Voting window | `pauseVoteDurationMs` = 15,000 ms |
| Requester cooldown | `pauseRequestCooldownMs` = 30,000 ms |
| Maximum paused duration | `maxPauseDurationMs` = 60,000 ms |
| Resume countdown | `resumeCountdownMs` = 3,000 ms |

Consensual multiplayer pausing extends the original five-minute policy. Live
pause status and local preferences stay outside the replay action stream. Replay
paces authoritative simulation state using logical time, so the live pause adds
no playback delay. [Gameplay decision](../product/GAME_RULES.md#consensual-multiplayer-pause)
[Wire contract](MESSAGES.md#implemented-match-pause-contract)

## Implementation files

The arena, lobby, and shared chat views read the same binding definitions.
The client app owns the local menu transitions and existing keyboard scope.
[Menu view](../../src/client/screens/arena-menu.ts)
[Preferences](../../src/client/input/settings.ts)
[Client integration](../../src/client/app.ts)

The pause client checks match identity and strictly increasing pause revisions.
On the server, pause handling extends the existing room scheduler. The game
rules handle frozen departures using the same outcome calculation as a live step.
[Pause client](../../src/client/arena/pause-client.ts)
[Shared protocol](../../src/shared/protocol/pause.ts)
[Server orchestrator](../../src/server/orchestrator.ts)
[Game rules](../../src/game/match.ts)

## Verification

Run `npm run check`, `npm test`, `npm run build`, and `git diff --check`. Use two,
three and four independent sessions to exercise the normal join/start path and
verify the menu above the same board at the same URL.
[Implementation plan and review owners](../planning/IN_GAME_MENU_PLAN.md)

Node 24.21.0 checks passed for all three TypeScript projects and all 740 Node
tests. The production build and `git diff --check` passed. Vite reported a
512.60 kB minified client chunk. The project package has no lint script.

The browser regression starts the built application on a loopback port and
opens an isolated browser context per player.
Use an existing Playwright installation and set `BROWSER_AUTOMATION_MODULE` to
its absolute module path if it is outside the project. The first argument selects
the engine and the second selects the player count. `CHROME_EXECUTABLE` and
`FIREFOX_EXECUTABLE` can select installed binaries. Match the Playwright version
to the browser protocols supported by those binaries.
[Browser regression](../../tests/browser/in-game-menu.ts)

```powershell
npm run build
2..4 | ForEach-Object { node --import tsx tests/browser/in-game-menu.ts chromium $_ }
2..4 | ForEach-Object { node --import tsx tests/browser/in-game-menu.ts firefox $_ }
```

The probe shortens the voting, cooldown and automatic-pause windows. It keeps
the three-second countdown. Screenshots and frame sampling summaries go to
`test-results/in-game-menu/`.

The WebSocket tests use independent connections and supplied times for
simultaneous requests, invalid and stale votes, eliminated players, cooldowns,
active flames and protection, and a second room running during a pause. A
live-scheduler case exercises automatic resume with otherwise idle clients.
[WebSocket tests](../../tests/server/orchestrator-pause.test.ts)

| Area | Observable result |
| --- | --- |
| Menu and input | Escape repeat, submenu/confirmation cancellation, chat priority, visible focus, and reconstruction-free transitions work while the timer runs. Opening releases movement and blocks held keys and bombs until a fresh press |
| Preferences | Key conflicts and Escape cancellation preserve the previous binding. Valid changes update hints/chat, survive refresh, and reset to defaults |
| Vote | Unanimous, decline, expiry, simultaneous requests, duplicate/stale/cross-match messages, eliminated senders, and departures produce the server-owned result |
| Freeze and resume | Timer, bomb fuse, flame lifetime, and damage protection hold. Chat and other matches continue. Manual and automatic resume use the same countdown and advance only fresh logical time |
| End and replay | A departure may finish a paused match. Results replace any menu. Local replay reproduces the final match without the real-time pause gap. The next match in the same client starts with fresh pause and menu state |
| Client rendering | Profile four players with movement, explosions, chat, and overlays. Report viewport size, engine, frame intervals, and workload independently of physical display and cross-machine qualification |

### Browser results on 2026-12-03 and 2026-12-04

The production probe runs a real server and separate clients on one Windows
machine. It includes a bomb detonation, room chat, manual and automatic resume,
paused forfeiture, completed offline playback, and a second match in the same
client. The second match verifies a fresh vote ID and one request per click.
The two-client tests also exercise the FPS display, reduced-motion preference,
gameplay hints, and chat preview visibility.

| Engine | Clients | Result |
| --- | ---: | --- |
| Chrome 158.0.8127.89 | 2, 3, 4 | Passed |
| Firefox 157.0 | 2, 3, 4 | Passed |

The four-client measurements at 1280×720 sampled the host's frame callbacks
around a detonation, chat, pause overlay, and countdown.

| Engine | Intervals | Mean FPS | p95 interval | Intervals over 25 ms |
| --- | ---: | ---: | ---: | ---: |
| Chrome | 698 | 58.16 | 17.0 ms | 6 |
| Firefox | 645 | 53.45 | 16.68 ms | 13 |

Sustained 60 FPS, full-length stress, and cross-machine qualification remain open.
