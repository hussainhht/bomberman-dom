# 02 · Dependency audit

> **Historical.** Written for Session 1. The first server was removed afterwards; the current
> state is in [Session 2](../session-2-cleanup/11_FINAL_REPORT.md).

## Original lock and execution model

At `beb2931b`, lockfile v3 contains 74 package entries excluding the project
root. Two are direct production dependencies. Of the remaining 72 development
entries, 53 have the optional flag, including platform-specific packages.
These counts describe the lock across platforms. The number installed on a
single Windows host can differ.

| Pin at baseline | Responsibility and compatibility constraint |
| --- | --- |
| Node 24.21.0, npm 11.16.0 | Use the project toolchain even when the shell defaults to a different Node. `.nvmrc` fixes Node and `.npmrc` enables exact saves |
| Rel3c `d67b47759843bae998599505c12cc1b64350e8e0` | Client state, DOM, lifecycle and recording. The installed package version alone does not identify its Git revision |
| `ws` 8.22.0 | WebSocket upgrades, protocol limits, ping/pong and integration peers. Browsers use native WebSocket |
| TypeScript 5.9.3, `@types/node` 24.10.1, `@types/ws` 8.18.2 | Strict ES modules, separate client, client-test and NodeNext server checks |
| `tsx` 4.23.15 | Runs TypeScript server entry, watch mode, tests and scripts. A checkout with dev packages omitted cannot run the existing startup command |
| Vite 8.3.4 | UI build, Pages build, development proxy, preview and development replay worker bundling |

Run `npm ci`, then `npm run check:dependencies`. The dependency guard checks
Rel3c's Git SHA against both lockfiles. It also runs before check, build,
dev and start. Playwright and browser binaries are independently installed
acceptance prerequisites. They are outside the application dependency graph.

## Registry audit on the original checkout

Both `npm audit --json` and `npm audit --omit=dev --json` reported findings
with npm 11.16.0. The full audit counted one critical and one high advisory.
The production subset counted one high advisory. Registry data may change.

| Baseline package | Exposure and first patched release in the relevant series |
| --- | --- |
| `ws` 8.22.0 | [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr), high. Automatically buffered pong replies can exhaust memory. Fixed in 8.23.0. The application payload cap alone does not address control frames |
| Vite 8.3.4 | [GHSA-p4f5-76q4-ffq7](https://github.com/advisories/GHSA-p4f5-76q4-ffq7), critical. The advisory concerns a network-exposed development server. The repository binds development to loopback and serves LAN builds from Node. Fixed in 8.3.7 on this line |

These findings predate Express. Review any security updates separately in
the lock diff, repeat both audits and exercise the actual Vite proxy,
WebSocket limits, browser client and production build after a version change.

**Result after the migration:** `ws` 8.23.4 and Vite 8.3.7 are installed, each in its own
commit. `npm audit` and `npm audit --omit=dev` report 0 vulnerabilities, also after a
clean `npm ci`. Rel3c, Node, npm, TypeScript and `tsx` are unchanged. The project owner
accepted the new pins on 2026-12-31; see
[ARCHITECTURE](../../docs/technical/ARCHITECTURE.md#express-and-security-pins--2026-12-30).

## Migration dependency decisions

Add `express` 5.3.0 to serve HTTP and `@types/express` 5.0.6 for strict
development checks. Keep Node's server for the shared upgrade port. Keep
the exact Rel3c Git revision and the existing npm workflow. The resulting
direct pins and full dependency graph are in the [manifest](../../package.json)
and [lockfile](../../package-lock.json).

- No new WebSocket protocol, persistence, DI framework or test runner is
  needed. Keep Express imports at the HTTP boundary.
- No body parser is needed for GET and HEAD. Generic static and compression
  middleware would require revalidating directory handling, redirects, ranges,
  MIME types, validators, encoding and cache policies. Reuse the contained
  file response logic behind Express.
- Avoid adding generic security middleware or a CORS allowlist by default.
  Preserve the same-origin client, development HMR, inline and blob workers,
  LAN invitations and existing file headers. Disable framework identification.
- The game and shared contracts do not need runtime imports from Express or
  Node transport. The original `game/match.ts` and `game/abilities.ts` refer
  to client record shapes with type-only imports. Moving those types is a
  separate cross-owner change.
