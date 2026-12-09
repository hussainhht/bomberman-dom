# In-game menu implementation plan

The existing Classic Client owns entry, lobby, combat, results, and replay at `/`.
Combat already has a Rel3c board, shared room chat, physical-key input, a monotonic
server clock, logical-time snapshots, and a recording worker. Keep their existing
ownership and use the supported connection departure flow for Leave Match. The
overlay is a sibling of the live board and uses the existing industrial palette,
fonts, and current smooth-art direction.

| Work | Player-visible outcome | Owner and reviewer | Dependencies and completion checks |
| --- | --- | --- | --- |
| Add the arena menu and focus transitions | Escape opens a local overlay over the existing arena. Resume and Escape restore focus, including from nested screens | Bader, review by Qasim | Extend `src/client/app.ts`, the arena screen, and the shared keyboard controller through public Rel3c APIs. Verify board identity, preserved socket, chat priority, repeated Escape, and held-key reset |
| Apply saved bindings and interface preferences | Controls can be rebound or reset. Hints and instructions show current controls | Bader, review by Qasim | Use one versioned preference store and bind it to input and arena presentation. Verify conflicts, cancellation, blocked shortcuts, invalid storage, fresh presses, and persistence |
| Add instructions and confirmed departure | Instructions show current bindings and existing rules. Leave Match confirms forfeiture and returns to Classic Entry | Bader, review by Hussain | Reuse shared rule configuration, pickup artwork, and the existing leave command. Verify cancellation, remaining player updates, final outcome, and retained preferences |
| Add room-scoped pause intents and votes | Eligible players see the requester, count, deadline, and voting controls while play continues | Hussain, review by Bader and Qasim | Extend shared protocol validation, server request handling, and match publication. Verify unanimous approval, declines, expiry, duplicate/stale/cross-match requests, cooldown, and voter-set changes |
| Freeze combat and synchronize resume | Match time and hazards hold for everyone. Resume uses one server-owned countdown | Hussain for scheduling, Qasim for rules, and Bader for UI, reviewed by all three | Use session time for deadlines and logical time for combat. Clear movement at freeze, reject combat input while frozen, and resume without simulation debt. Verify automatic resume, chat, departures during freeze, recovery, and room isolation |
| Qualify integrated behavior | Match, result, and replay remain usable across menu and pause transitions | Bader, review by Hussain and Qasim | Run regression tests on real independent browser sessions and authoritative server fixtures. Check recorded time and order, repeated rounds and cleanup, four-player frame timing, and responsive layout |

## Boundaries and edge cases

- One keyboard-priority path handles capture, focused chat, Escape navigation,
  and gameplay. Opening a menu releases movement through the existing input
  controller. Require a fresh key press when control returns.
- Pause authority stays with the server and applies only to the addressed match.
  Voting and countdown deadlines continue on the session clock. While frozen,
  existing departures and terminal-outcome rules still apply.
- The browser projects countdown text from server timing and waits for server
  confirmation before resuming. The replay timeline reads executed logical time
  and excludes local menus, keybindings, and wall-clock pause gaps.
- Use the existing shared chat component. Incoming messages and connection
  processing continue while combat is frozen. Pause notices have their own UI.
- Run `npm run check`, `npm test`, `npm run build`, and `git diff --check`.
  Use the [menu and pause checks](../technical/IN_GAME_MENU.md#verification) to
  cover two-, three-, and four-player matches in Chrome/Chromium and Firefox.
