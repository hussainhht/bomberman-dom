# Two-week task plan

**Deadline:** Day 14. Have all required features working by Day 10. Finish testing
and preparation by Day 12. Keep Days 13–14 for unexpected problems.

Day 1 means the first meeting and work session. Put actual dates beside the days
during the meeting. Check that everyone has enough time: the estimate assumes
about 4–6 focused hours per person on ten working days, including art and testing.

**Status:** Proposed assignments for the three-person team. Agree the theme,
backend technology, and detailed game rules together. Bader, the project lead, owns the
requested replay feature. Separate replay spike/evaluation files remain excluded.
Use [PRD.md](PRD.md) for the full requirements.

## 1. What the player should experience

1. Open the game and see a text box asking, “What is your nickname?”
2. Enter a display name, such as “Bader,” and press “Join.”
3. See a waiting screen showing the joined players and a count such as “2 / 4.”
4. Type messages to the other players while waiting.
5. When the agreed start condition is reached, see “Game starts in 10,” then 9,
   8, and so on. All players see the same countdown.
6. Enter the game, move around, place bombs, collect upgrades, and see remaining lives.
7. See who won when the match finishes.
8. Press **Watch replay** to watch the completed match again, with Play/Pause,
   Restart, and Back to results controls.

If the connection fails, the player should see an understandable message such as
“Could not connect. Try again.” Agree the wording and recovery behavior together.

## 2. Who builds what

| Person   | Main responsibility                                                                                                     | Example                                                                                             |
| -------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Bader    | Build the game display, controls, performance, and replay using Rel3c; source the complete sprite set; lead the project | Choose matching images, display moving players/explosions, and let the player watch the match again |
| qalnasha | Build the rules that decide what happens in the game                                                                    | Decide whether a player can move into a particular cell                                             |
| hussainali7 | Connect the players; build the name-entry, waiting, and chat screens and their server behavior                          | A player enters a name, waits with others, chats, and starts the match                              |

hussainali7 builds both the chat panel and message delivery. For movement, Bader's code displays the character; qalnasha
calculates its valid position; hussainali7 sends that position to every player.

## 3. How everyone works without waiting

Agree on the information exchanged during the first meeting. Each person can then
build and check their part using small temporary examples.

- **Bader:** Use sample game information with a map, player positions, bombs, and
  update times. Build the game display and replay using these examples while
  hussainali7 builds the server connection.
- **qalnasha:** Use a small test program that creates a map, asks a player to move,
  places a bomb, and advances game time. Check the results without a browser or
  connected players.
- **hussainali7:** Use temporary game functions that return simple player positions.
  Build the name-entry/waiting/chat screens and test connections, messages, and
  timers while qalnasha builds the real rules. Use sample player lists/messages
  when testing a screen independently of the server.
- **Everyone:** Use colored squares or simple images until final sprites are ready.

**Sprite approach:** Find free assets online or generate them with AI. No manual
drawing is planned. Bader is in charge of assets: he sets the visual direction,
reviews every group, and handles asset display in the game. **For now** he has
allocated asset groups as follows. Everyone uses Bader's chosen pack or AI style
reference so the game keeps one consistent style.

| Owner | Asset group |
| --- | --- |
| hussainali7 | Characters: four distinguishable player variants and their animation states |
| qalnasha | Three power-ups; interface/HUD images (life indicator, player identity markers, buttons, screen styling) |
| Bader | Arena (floor, walls, blocks), bombs, and explosions |

Each owner selects or generates their files, checks style/sizes, and prepares
them; Bader maintains one shared asset checklist. Two display views, isometric and a classic-style 3/4
view, are tested with the initial assets before one is chosen.
Prefer one matching asset pack or one shared AI style reference. Record source
links, licenses, and required credits for downloaded assets; keep the tool/prompt
and original files for AI-generated assets. Check dimensions, transparent backgrounds,
and animation frames before using the images in the game.

Spend a limited initial session finding a suitable pack or choosing the AI style
on Days 2–3. Review a small sample with the team by Day 4 and finish the set by Day 7.
Keep animation scope small so sourcing does not displace game/replay development.
The other two people continue coding with placeholders throughout this work.

A “mock” means a temporary replacement used during development. “Integration”
means connecting the real parts and checking them together. Development can
continue independently; the finished multiplayer game still requires integration.

Replace temporary parts with real ones on Days 4 and 8. A feature is finished only
when the real game works, not just its temporary example.

## 4. Bader's tasks: game display, controls, and replay

| ID | When        | What Bader builds                                                                                                                                     | How to check it                                                                                                                                                   |
| -- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1 | Day 1       | Start a browser page using Rel3c and prepare sample game information                                                                                  | The page opens and shows example players without needing a running server                                                                                         |
| A2 | Days 2–4   | Use Rel3c to record the initial map/players and incoming game updates with their match times                                                          | A short sequence can be recorded independently using example updates; actual match updates enter through the same path by Day 4                                   |
| A3 | Days 5–7   | Display a captured match in a separate replay view, reusing the game display                                                                          | Recorded positions, bombs, explosions, lives, and pickups appear in their original order without a live server connection                                         |
| A4 | Days 8–10  | Add Watch replay, Play/Pause, Restart, and Back to results; play updates at the recorded pace                                                         | A completed match can be watched, paused, resumed, and restarted; playback does not send movement/bomb requests or change the live match                          |
| A5 | Days 3–4   | Draw the whole map and players; read movement keys and send requests through hussainali7's connection code                                               | Two real browsers show each other's movement on Day 4; walls, blocks, and players remain visible                                                                  |
| A6 | Days 5–7   | Draw bombs, explosions, power-ups, life counters, and the winner screen                                                                               | Given game information displays correctly: a bomb appears, flames appear/disappear, a life count changes, and a winner is shown                                   |
| A7 | Days 2–7   | Lead asset work: set the visual brief; find or AI-generate the arena, bomb, and explosion sprites; review all teammates' assets; track the files        | Candidate pack/style chosen on Days 2–3; representative samples reviewed by Day 4; all required files, size/background checks, and source records ready by Day 7 |
| A8 | Days 8–10  | Replace temporary images with final sprites and improve movement/display speed                                                                        | Four players can play with readable artwork; performance measurements check the 60 FPS/no-frame-drop requirement                                                  |
| A9 | Days 11–12 | Check the game/replay in Chrome/Firefox; measure recording cost and document client setup                                                             | Game controls, results, and replay work; recording preserves the performance target; setup instructions work from a clean checkout                                |

Bader also runs the short daily progress check, records decisions, and asks the evaluator
about the unclear start rule. Allow time for these duties; each teammate fixes
problems in their own work.

## 5. qalnasha's tasks: game rules

| ID | When        | What they build                                                                                               | How to check it                                                                                                                               |
| -- | ----------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| B1 | Days 1–2   | Create the map: fixed walls, random destructible blocks, and corner starting positions                        | Every player starts in a different corner and can escape their first bomb; the same map information can be sent to everyone                   |
| B2 | Days 2–4   | Move players and prevent movement through walls or intact blocks                                              | Test movement into free cells, walls, and blocks; real movement is ready to connect on Day 4                                                  |
| B3 | Days 5–6   | Place bombs, enforce the player's bomb limit, and explode bombs after the agreed delay                        | Extra bombs are rejected when the limit is reached; placed bombs explode at the expected time                                                 |
| B4 | Days 5–6   | Spread flames in four directions and destroy blocks                                                           | Walls stop flames; blocks follow the agreed blocking rule; destroyed blocks disappear from game information                                   |
| B5 | Days 7–8   | Remove lives, handle agreed recovery/protection, eliminate players, and decide the result                     | Players begin with three lives; the third life loss eliminates them; the remaining player wins; agreed simultaneous-death behavior is checked |
| B6 | Days 7–9   | Randomly create power-ups after block destruction and apply the three upgrades                                | Bomb capacity increases by one, flame range increases by one cell, and movement speed increases                                               |
| B7 | Days 7–9   | Test explosions near walls/corners, several bombs exploding together, damage protection, and power-up pickups | Recorded rules hold in these cases; several flame cells do not incorrectly remove all lives at once; each pickup has one agreed effect        |
| B8 | Days 10–12 | Check difficult rule cases and fix problems found during real matches                                         | Repeated matches start cleanly; bomb collisions, damage, pickups, and outcomes follow the recorded rules                                      |
| B9 | Days 2–10  | Find or AI-generate power-up and interface/HUD images in Bader's style; help integrate them                    | Style chosen with Bader by Day 3; samples reviewed in the arena/screens by Day 4; full set and source records ready by Day 7; readable in both candidate views |

B1 status: map generation is implemented in `src/game/map.ts` with tests in
`tests/game/map.test.ts`; layout rules are in [docs/GAME_RULES.md](docs/GAME_RULES.md).
B9 runs alongside B2–B6 and adds to qalnasha's Days 2–7 workload; raise it at the
daily check if rule tasks slip.

The rule tests use supplied player actions and game time. They do not require the
other two people's finished work.

## 6. hussainali7's tasks: joining, waiting, chat, and connections

| ID | When        | What they build                                                                                                 | How to check it                                                                                                                                             |
| -- | ----------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 | Days 1–2   | Start the server, connect players with WebSockets, and build the nickname text box/Join button using Rel3c      | Empty names are rejected; joining connects the browser and assigns a unique player ID; sample data lets the page be checked independently                   |
| C2 | Days 2–3   | Build the waiting page and server player list; show names and the count out of four                             | Joining/leaving changes the screen for everyone; a fifth player cannot enter a full match                                                                   |
| C3 | Days 2–3   | Build the chat message list, text box, and Send button; deliver messages to the same match                      | Messages show sender names, stay within the match, and typing does not trigger gameplay shortcuts                                                           |
| C4 | Days 2–3   | Build the shared countdown and display “Game starts in 10,” then 9, 8, etc., using clarified rules            | Every browser starts from the same server timing; tests cover agreed player counts and joins/leaves                                                         |
| C5 | Days 3–4   | Write the browser connection code and connect qalnasha's movement rules to it                                   | Bader's client sends movement requests; the server calculates positions and sends them to both real browsers by Day 4                                       |
| C6 | Days 5–8   | Send updated bombs, flames, blocks, lives, power-ups, and results to everyone                                   | Connected players see the same changes during a real match                                                                                                  |
| C7 | Days 5–10  | Handle players leaving, connection failures, and end-of-match behavior; show understandable connection messages | Remaining players receive correct information; failures show messages such as “Connection lost”; old connections/timers do not interfere with a new match |
| C8 | Days 5–6   | Test joining/waiting/chat screens across separate browsers, including leaving during countdown and full rooms   | Screens agree with server player counts/timing; chat stays in the correct match; agreed join/leave policies work and failures have clear messages           |
| C9 | Days 11–12 | Test four players, test across computers, and document server startup                                           | Four players see the same match; another teammate can start the server from the instructions                                                                |
| C10 | Days 2–10 | Find or AI-generate the character sprites (four player variants, agreed animation states) in Bader's style; help integrate them | Style chosen with Bader by Day 3; samples reviewed in the arena by Day 4; full set and source records ready by Day 7; players distinguishable in both candidate views |

C10 runs alongside C2–C8 and adds to hussainali7's Days 2–7 workload; raise it at
the daily check if connection tasks slip.

If the evaluator has not clarified exactly-two-player starts, build the other
connection/chat work and keep timer rules easy to change. That required behavior
cannot be called finished until the decision is recorded.

## 7. What to agree before splitting up

Spend part of Day 1 writing a small shared reference with examples:

| Agreement                                                                                  | Why it matters                                                                                     |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| How each player is identified                                                              | All three people must refer to the same player consistently                                        |
| How a position is described                                                                | Agree row/column or x/y and the units, so characters appear in the right place                     |
| What information describes a map, player, bomb, and power-up                               | Bader's game display needs to understand qalnasha's results and hussainali7's messages                |
| What messages mean “move,” “place bomb,” and “send chat”                             | Bader's game controls must send requests hussainali7 understands                                      |
| Who keeps time and decides game results                                                    | The server sends one shared countdown and match result                                             |
| Match-update times and order, initial map/players, and final result                        | Bader's replay can record a complete match without asking the others to build a second game system |
| Theme, sprite owners, matching asset pack or AI style, image sizes, and animation scope    | Owners supply one consistent set; the team reviews the direction and samples                       |
| How to start each person's work                                                            | Each track needs a small way to run and check it independently                                     |

**Proposed approach:** The server decides the true game state. qalnasha provides
the game-rule functions; hussainali7 calls them and sends their results; Bader displays
those results through Rel3c. Confirm the backend choice at the meeting.

Bader maintains the shared reference. hussainali7 supplies example messages; qalnasha
supplies example game information. Each person can make small local examples while
those documents are being refined.

Agree where files live to avoid editing the same files unnecessarily: Bader owns
game/replay display code and shared client startup; qalnasha owns rule code;
hussainali7 owns name-entry/waiting/chat screens and connection/server code. hussainali7
uses public Rel3c APIs and supplies screen modules that Bader's client startup can load.
Use [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) as the proposed folder/file layout;
confirm the backend and setup choices before scaffolding.

## 8. Replay scope and checks

Bader owns recording, replay display, timing, controls, and verification. The initial
version watches the latest completed match in the current browser session.
It does not include replay downloads/uploads, a saved-match library, timeline
seeking, speed adjustment, or chat playback.

- Record the initial match information and authoritative server updates, including
  their match times/order, through Rel3c actions. Record all players represented
  in those updates, rather than just one player's keys. This replays what the browser
  received; it does not require the backend to run Rel3c.
- Keep chat, UI buttons, and network side effects outside the recorded match state.
- Use a separate replay view so playback cannot change the active game's state.
  Reuse the map/player/bomb display rather than building a second renderer.
- Play captured updates according to match time. Rel3c's “run everything” operation
  alone jumps to the end; it does not provide watchable timing automatically.
- Put playback buttons in a live control area separate from the replay app, whose
  normal input handlers are disabled. Prevent network requests during playback.
- Configure recording limits explicitly and check whether capture reached the end
  of the match. Rel3c's default rolling recording removes older history. Show a
  clear unavailable/incomplete message if full-match capture fails.
- On Days 11–12, watch a real four-player match without a server connection; compare
  its map, bombs, pickups, lives, and result. Check pause/resume/restart and measure
  recording/playback performance throughout the intended match duration.

qalnasha supplies the same complete game information already needed for live play.
hussainali7 includes agreed order/time information in updates. Bader can develop against
examples first; these are shared data agreements, not additional replay systems
assigned to the others. Do not add the previously deferred spike/evaluation files.

## 9. Two-week checkpoints

| Due         | What the team demonstrates                                                                                                                               |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Day 1       | Theme, responsibilities, message/data examples, and independent ways to test are agreed                                                                  |
| Day 4       | Two real players enter names, wait together, exchange chat messages, move, and see one another; sprite samples reviewed; game-update recording connected |
| Day 8       | A real match includes bombs, destroyed blocks, lost lives, elimination, and a winner                                                                     |
| Day 10      | Required gameplay, final images, and basic post-match replay work, including power-ups, clarified countdown rules, and four-player behavior              |
| Day 12      | Four-player tests, separate-computer tests, Chrome/Firefox checks, replay checks, performance checks with recording enabled, and setup instructions pass |
| Days 13–14 | Fix unexpected remaining problems and submit                                                                                                             |

Each day, spend ten minutes answering: what finished, what comes next, and what
needs help. Review small changes regularly and connect completed work as it arrives,
rather than leaving all joining-up work to Day 10.

If a checkpoint fails, write down the exact problem and assign its owner. Others
continue their own tasks using temporary examples. Cut decorative polish first;
keep required features and the testing days. Replay is part of Bader's planned work;
seek/speed/library additions and bonus game modes remain outside the two-week plan.
If the added workload misses a checkpoint, raise the scope/time issue with the
project lead, Bader, instead of silently dropping replay or using up the testing buffer.
