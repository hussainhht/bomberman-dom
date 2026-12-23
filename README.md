# Bombing Bad

A Breaking Bad-themed, Bomberman-style browser game for 2 to 4 players, drawn
with DOM and CSS using [Rel3c](https://github.com/l3acler/Rel3c).

![Four players in the Super Meth Lab arena while bombs go off](docs/images/gameplay.jpg)

## Play

You need Git, npm and Node.js (version in [.nvmrc](.nvmrc), currently 24).
Players need a computer with a keyboard; there are no touch controls.

```sh
npm ci
npm run play
```

1. Open **http://127.0.0.1:3000** on the computer running the game.
2. Enter a nickname and press **Create Lobby**.
3. Press **Invite link** and send the link to your friends.
4. Friends on the same Wi-Fi open it, enter a nickname and join. If their page
   does not open, allow Node.js through the firewall on your computer.

A match needs at least two players. The second player starts a 20-second wait for
others, then a 10-second countdown. A fourth player starts the countdown at once.
The host can change the map until the countdown begins. To try it alone, open the invite link in a second browser window.
Stop the server with Ctrl+C.

## Controls

| Key | Action |
| --- | --- |
| W A S D or arrow keys | Move |
| Space | Place a bomb |
| T | Chat |
| Escape | Menu: settings (change keys, sound), how to play, pause vote |

## Rules in short

- Each player has 3 lives. Any blast hurts, including your own.
- A match lasts at most 5 minutes. The last player standing wins. If several
  players survive the time limit, it is a draw.
- Bombs explode after 3 seconds in four directions and can set off other bombs.
- Destroyed crates can drop power-ups: more bombs, longer flames, more speed, or
  a poison that slows you for a short time.
- Every 20 seconds, marked cells may receive falling bombs. This "bomb rain" is
  a provisional extra.
- After a match you can Play Again or Watch Replay.

Full rules: [GAME_RULES.md](docs/product/GAME_RULES.md).

## Play over the internet

`npm run play` is for one local network. Internet play needs a host that runs a
continuous Node.js process and supports WebSockets. Run `npm ci` and
`npm run build`, then `npm start` with `SERVER_HOST=0.0.0.0`; the port is read
from `PORT`. Which host to use is still an
[open decision](docs/planning/OPEN_DECISIONS.md#6-setup-details-ownership-and-delivery),
and no internet deployment has been checked.

## Develop

Run `npm run dev:server` and `npm run dev` in two terminals, then open
http://127.0.0.1:5173. Before sharing changes, run:

```sh
npm run check
npm test
npm run build
```

See the [development guide](docs/technical/DEVELOPMENT.md), the
[documentation index](docs/README.md) and [AGENTS.md](AGENTS.md).

| Need | Source |
| --- | --- |
| Requirements and acceptance R01-R14 | [PRD.md](docs/product/PRD.md) |
| Gameplay rules | [GAME_RULES.md](docs/product/GAME_RULES.md) |
| Lobby and results | [LOBBIES.md](docs/product/LOBBIES.md), [POST_MATCH.md](docs/product/POST_MATCH.md) |
| Stack and ownership | [ARCHITECTURE.md](docs/technical/ARCHITECTURE.md) |
| Formats, timing, messages and replay | [INTERFACES.md](docs/technical/INTERFACES.md) |
| Plan and decisions | [PROJECT_PLAN.md](docs/planning/PROJECT_PLAN.md), [OPEN_DECISIONS.md](docs/planning/OPEN_DECISIONS.md) |
| Visual style | [STYLE_GUIDE.md](docs/art/STYLE_GUIDE.md) |

## Art and licenses

Art sources, prompts and licenses are recorded in [ASSETS.md](docs/art/ASSETS.md);
fonts and their notices are in [FONT_ASSETS.md](docs/art/FONT_ASSETS.md). Sound
effects are generated in the browser, so there are no audio files.
