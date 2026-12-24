# Game modes, bots, abilities, victory and ranking

**Updated:** 2026-12-24.
**Decision status:** Proposed. Requested as a major update on 2026-12-24 and
implemented for review. Bader has not approved the rules, names or tuning yet.
**Implementation status:** Implemented and tested; see [Checks](#checks).

This page owns the two modes, playing with bots, the map vote, the signature abilities, the victory scene and the
ranking. Everything else in [GAME_RULES.md](GAME_RULES.md) applies to both modes.

## Modes

| Mode | Wire value | Rules |
| --- | --- | --- |
| Classic | `classic` | The existing rules, unchanged. Characters are cosmetic. No ability state exists on the server or the wire. |
| Bad Blood | `bad_blood` | The same rules plus one signature ability per character. |

- A new room starts without a mode. Its host picks one of two large cards. Guests
  see that the host is choosing, then see the mode on a plate in the lobby.
- Only the host can change the mode, and only while the room is waiting. The
  countdown locks it. If nobody has chosen by then, the room plays Classic.
- If the host leaves first, the next host gets the choice.
- The mode belongs to the room. A rematch room keeps it without asking again, and
  its host can still change it.

## Playing with bots

| Way to play | Who takes part | Where it runs |
| --- | --- | --- |
| **Play vs Bots** on the start screen | One person and three bots | In the browser, without the server |
| **Bots** 0–3 in an online lobby | Two or more people, the rest bots | On the server, like any online match |

- Bots work in both modes and use the same rules, speed and abilities as people.
- Only the host changes the number, and only while the room is waiting.
- An online match starts by itself only with two or more people. One person with bots
  presses **Ready**.
- Bots only fill empty seats. When a person joins a full room, a bot leaves. When
  the person leaves again, a bot comes back.
- A bot gives up its character if a person wants it.
- People and bots that fill all four seats start the countdown at once.
- Bots do not vote for the map or on a pause.
- A rematch keeps the number of bots.
- The match ends as soon as only bots are left (`only_bots_left`), and the
  [ranking](#ranking) picks the winner. This also applies to solo play.
- When a person leaves a match, a bot takes over their character. It keeps the lives,
  upgrades and position. The person gets it back if they return.

### Difficulty

The host, or the person playing alone, picks one level for all bots.

| Level | How it plays |
| --- | --- |
| Easy | Wanders, notices other people's bombs 1.5 s before the blast, plants few bombs, never hunts anyone and never uses an ability |
| Hard (default) | Goes after players and pickups, dodges at once and uses its ability |

Both levels follow the same rules, speed and lives as people. In 30 automatic
matches between the two levels, hard won 27.

Seating lives in `src/shared/bots.ts`, decisions in `src/game/bots.ts`.

## Map vote

The arena is chosen only on the three cards shown during the countdown. The host
no longer has an arena list in the lobby, but still sets the map size. The most
votes win. If nobody votes, the room plays its current map when that is one of the
cards, and otherwise the first card.

The three cards are drawn at random from all seven maps. *Midnight Freight*, *The
Money Stash* and *The Laundry* were added on request on 2026-12-24 and await Bader's
review. Maps differ in art only: the walls, block density and rules are the same.

## Match events

Snowfall, Desert Dust Storm and Blue Sky Shower are weather effects on the board.
They change nothing in the rules.

- 70% of matches get events. The others stay clear.
- The first starts 8–45 s into the match. The next follows 15–50 s after the last
  one ends, never the same kind twice in a row.
- The match ID decides all of it, so every player and the replay see the same.

The schedule lives in `src/client/arena/match-events.ts`.

## Signature abilities

Default key **E**, or the button on the touch pad. The key can be changed in
Settings. A second player on the same keyboard uses `/`.

| Character | Ability | Effect | Cooldown | Counterplay |
| --- | --- | --- | --- | --- |
| Walter White | Remote Reaction | Plants a bomb with a 6 s fuse. A second press, 0.4 s later or more, sets it off. It counts towards bomb capacity | 12 s | Red light. Other blasts set it off |
| Jesse | Full Send | 1.4× speed for 2.5 s | 12 s | Bombs still block |
| Mike | Quiet Cleanup | Removes the nearest player bomb within 2.5 tiles | 14 s | One bomb per use |
| Hank | Search Warrant | Marks what crates within 3.5 tiles hide, crosses off empty ones, and opens the nearest one with an upgrade | 16 s | Everyone sees the markers |
| Gus Fring | House Special | Leaves a fake bomb for 3 s. It blocks the way and ends in smoke | 9 s | The bomb count on the player card does not change |
| Saul Goodman | Fine Print | Calls in the most needed upgrade up to 3 tiles ahead after 1.5 s | 18 s, 3 uses | Anyone can take or burn it |
| Tuco Salamanca | Blowout | The next bomb within 6 s reaches 2 tiles further and burns through one crate | 14 s | Red glow on the player and the bomb |
| Skyler White | Frozen Assets | The nearest opponent within 4 tiles moves at 0.6× for 2.5 s | 13 s | Stay away. No second hit for 6 s |

- Every ability is locked for the first 3 s of match time.
- The server decides everything. It refuses a use in Classic, after elimination,
  on cooldown, with no uses left or with no target. A refusal costs nothing.
- Fake bombs are never labelled in a snapshot. Only the owner's own request
  result names the fake.
- Values live in `src/shared/abilities.ts`; rules live in `src/game/abilities.ts`.

To add an ability: add its definition, then its handler. Both records are typed
per ability, so the compiler reports anything missing.

## Victory scene

The scene is local presentation after `game:end`. The match is already over on
the server, so nobody waits for it and it changes nothing. It plays once.

| Time | What the player sees |
| --- | --- |
| 0 ms | The last blast hangs. Input is already closed |
| 550 ms | The camera moves to the winner and the lights go down |
| 1,650 ms | Spotlight, and the character's own performance |
| 2,450 ms | The nickname, with one true line about how the match was won |
| 5,000 ms | The winner steps over to the ranking |

- Click, Enter or Escape skips it after 1.2 s, for that player only.
- Reduced motion goes straight to the ranking, and so does a refresh.
- Click the winner on the ranking for an encore.

To add a character: add an entry in `src/client/victory/scenes.ts` and its
choreography in `victory.css`.

## Ranking

The server ranks the players once, when the match ends, and sends the result as
`outcome.standings`.

1. Players who are still in come first, then those who survived longer.
2. If that is equal: more lives left, then more eliminations, crates and power-ups.
3. If everything is equal, the earlier seat. People are seated before bots.

Every player has their own place, so first place is never shared. The owner of the
bomb gets the credit for an elimination, but not for their own. Each row also shows survival time, crates broken
and power-ups collected. Nothing is stored between matches.

Online, **Play Again** already takes everyone to one shared lobby, so there is no
separate Return to Lobby button. The local game has both: Play Again goes straight
to the map vote, and Return to Lobby waits.

## Wire additions

| Message or field | Direction | Content |
| --- | --- | --- |
| `room:set-mode` | Client to server | `roomId`, `requestId`, `{ "gameMode": "classic" }` or `"bad_blood"`. Same authority and lock as `room:set-map` |
| `room:set-bots` | Client to server | `roomId`, `requestId`, `{ "botCount": 2 }`, a whole number from 0 to 3. Host only, while waiting |
| `botCount` and `players[id].bot` | Room updates | The number the host asked for, and `true` for a bot |
| `room:set-bot-difficulty` | Client to server | `roomId`, `requestId`, `{ "botDifficulty": "easy" }` or `"hard"`. Host only, while waiting |
| `player:ability` | Client to server | `matchId`, `requestId`, `{}`. The server picks the ability from the character |
| `gameMode` | Room updates and `game:start` | The mode, or `null` in a room that has not chosen |
| `state.players[id].ability` | Snapshots, Bad Blood only | Cooldown, uses left and active timers, in match time |
| `state.effects` | Snapshots, Bad Blood only | Short-lived marks on the board |
| `bombs[id].variant` | Snapshots, Bad Blood only | `remote` or `blowout` |
| `state.outcome.reason` | Final snapshot | Adds `only_bots_left` |
| `state.outcome.standings` | Final snapshot | The ranking above |

Request refusals: `ABILITIES_DISABLED`, `PLAYER_NOT_ACTIVE`, `ABILITY_NOT_READY`,
`ABILITY_USED_UP`, `ABILITY_NO_TARGET`, `ABILITY_BLOCKED`.

## Checks

Checked on 2026-12-24 with Node 22.19 on Windows 11:

- Rules: `tests/game/abilities.test.ts`, `tests/game/standings.test.ts`.
- Rooms and authority: `tests/server/game-mode.test.ts`, `tests/server/hybrid-room.test.ts`.
- Bots: `tests/game/bots.test.ts`, `tests/game/seat-bots.test.ts`, `tests/client/solo-switch.test.ts`.
- Client: `victory`, `ability-hud`, `local-mode`, `leaderboard` and `help` in `tests/client/`.
- Real matches in Chrome 159 and Firefox 159: both modes, all eight characters,
  a draw, a leaving host, late joining, rematch, skip, encore, replay, reduced
  motion, a phone-sized touch screen and the Pages build.
- Bots in Chrome 159: solo on a desktop, on a phone-sized screen, over a LAN address
  and with the server stopped, and two people with two bots through a rematch.
- After the Proposed update of the same day: two levels of bots, weather and the
  winner rules have unit tests. Chrome 159 played a solo refresh, a bot taking over
  after a person left, and online matches with two and four people.

Open: playtesting the balance and the bots with people, cross-machine play, and Bader's approval.
