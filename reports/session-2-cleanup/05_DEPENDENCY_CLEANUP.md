# 05 · Dependencies

**Nothing could be removed.** All nine direct packages are used, and the retired server
brought no package of its own: it used `ws`, which the game needs.

| | Original | Session 1 | Now |
| --- | ---: | ---: | ---: |
| Direct runtime packages | 2 | 3 | 3 |
| Direct development packages | 5 | 6 | 6 |
| Packages in the lockfile | 74 | 158 | 158 |
| of these, needed at run time | 2 | 70 | 70 |

| Package | Used by |
| --- | --- |
| `express` 5.3.0 | `src/server/http/` only |
| `ws` 8.23.4 | `src/server/realtime/transport.ts`; tests and tools use its client |
| `Rel3c` at `d67b4775…` | The browser client |
| `tsx`, `typescript`, `vite`, `@types/*` | Starting, checking and building |

The 84 extra packages since the original are Express: 67 at run time below it, Express itself,
and 16 for development, which are the types of Express and fallback files of the Vite 8.3.7 bundler.
They cannot be trimmed without replacing Express.

`tests/server/architecture.test.ts` now fails if a package is used without being declared, or
declared without being used. Pins are exact and the Rel3c revision is unchanged. No package was
upgraded.

## Checked in a separate clean checkout

| Command | Result |
| --- | --- |
| `npm ci` | Installed, 37 s |
| `npm run check:dependencies` | Rel3c matches its pin |
| `npm audit` | 0 vulnerabilities |
| `npm run build` | Built, 3.7 s |

`npm ci` prints one notice: `esbuild` has an install script that npm 11 wants approved. It is
older than this work and the build works without it.
