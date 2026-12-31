import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { posix } from "node:path";
import { test } from "node:test";
import ts from "typescript";

// The shape of the code itself: one server, clear layers, and nothing left over.

/** `target` is a path from the project root, or the name of a package. */
type Import = { target: string; typeOnly: boolean; isPackage: boolean };
type Module = { text: string; code: string; imports: Import[] };

const root = new URL("../../", import.meta.url);

function read(path: string, text: string): Module {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  const imports: Import[] = [];
  const add = (specifier: ts.Node | undefined, typeOnly: boolean) => {
    if (!specifier || !ts.isStringLiteralLike(specifier)) return;
    // Written with .js for the .ts file behind it, and with a question for Vite in the case of workers and pictures.
    const target = specifier.text.replace(/\?.*$/, "");
    const isPackage = !target.startsWith(".");
    imports.push({ typeOnly, isPackage, target: isPackage ? target : posix.join(posix.dirname(path), target).replace(/\.js$/, ".ts") });
  };
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const named = clause?.namedBindings;
      add(node.moduleSpecifier, Boolean(clause && (clause.isTypeOnly ||
        (!clause.name && named && ts.isNamedImports(named) && named.elements.every(element => element.isTypeOnly)))));
    } else if (ts.isExportDeclaration(node)) add(node.moduleSpecifier, node.isTypeOnly);
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) add(node.arguments[0], false);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node.argument.literal, true);
    // Workers: new URL("./worker.ts", import.meta.url).
    else if (ts.isNewExpression(node) && node.expression.getText() === "URL" && node.arguments?.[1]?.getText() === "import.meta.url") {
      if (/\.[jt]s["'`]$/.test(node.arguments[0]!.getText())) add(node.arguments[0], false);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const code = ts.createPrinter({ removeComments: true }).printFile(source);
  return { text, code, imports };
}

const modules = new Map<string, Module>();
for (const file of await readdir(new URL("src/", root), { recursive: true })) {
  const path = `src/${file.replaceAll("\\", "/")}`;
  if (path.endsWith(".ts")) modules.set(path, read(path, await readFile(new URL(path, root), "utf8")));
}
const manifest = JSON.parse(await readFile(new URL("package.json", root), "utf8")) as { scripts: Record<string, string>; dependencies: Record<string, string> };

const inside = (path: string, ...folders: string[]) => folders.some(folder => path.startsWith(`src/${folder}/`));
const where = (pattern: RegExp) => [...modules].flatMap(([path, { code }]) => [...code.matchAll(pattern)].map(() => path));
/** Every import that breaks a rule, as "importer -> target". */
const offenders = (forbidden: (path: string, target: string, typeOnly: boolean) => boolean) =>
  [...modules].flatMap(([path, { imports }]) => imports.filter(({ target, typeOnly }) => forbidden(path, target, typeOnly)).map(({ target }) => `${path} -> ${target}`));

function reached(entries: string[], follow: (link: Import) => boolean = () => true): Set<string> {
  const seen = new Set<string>();
  const queue = [...entries];
  for (let path = queue.pop(); path; path = queue.pop()) {
    if (seen.has(path) || !modules.has(path)) continue;
    seen.add(path);
    queue.push(...modules.get(path)!.imports.filter(follow).map(({ target }) => target));
  }
  return seen;
}

test("every source file belongs to the running game", () => {
  assert.ok(modules.size > 80, "the scan found the project");
  for (const [path, { imports }] of modules) {
    for (const { target } of imports) assert.ok(!target.startsWith("src/") || !target.endsWith(".ts") || modules.has(target), `${path} imports ${target}`);
  }
  const used = reached(["src/server/main.ts", "src/client/main.ts"]);
  assert.deepEqual([...modules.keys()].filter(path => !used.has(path)), [], "nothing loads these files");
});

test("the retired server and its parts have not come back", () => {
  const retired = {
    server: ["websocket", "rooms", "connections", "matches", "movement-match", "rule-session", "authoritative-delivery", "lobby-preview"],
    "shared/protocol": ["authority", "chat", "connection", "join", "room", "lifecycle"],
    shared: ["types"], game: ["map", "seedGen", "movementSnapshot"], "client/network": ["authoritative"],
  };
  for (const [folder, names] of Object.entries(retired)) for (const name of names) {
    assert.ok(!existsSync(new URL(`src/${folder}/${name}.ts`, root)), `src/${folder}/${name}.ts was removed on purpose`);
  }
  assert.deepEqual([...modules.keys()].filter(path => /(^|[/._-])(legacy|archive|deprecated|backup|old)([/._-]|$)/i.test(path)), []);
  assert.deepEqual(where(/enableOrchestrator|createRoomStore|createLobbyStepper/g), [], "one server, without a switch between two");
});

test("rules and shared code know neither browser nor server, and the two sides do not know each other", () => {
  assert.deepEqual(offenders((path, target) => inside(path, "game", "shared") && !inside(target, "game", "shared")), []);
  assert.deepEqual(offenders((path, target) => inside(path, "client") && (inside(target, "server") || target.startsWith("node:"))), []);
  assert.deepEqual(offenders((path, target) => inside(path, "server") && inside(target, "client")), []);
  // The ambient clock and chance would make a replay differ from its match.
  assert.deepEqual([...modules].filter(([path, { code }]) => inside(path, "game") && /\bMath\.random\(|\bDate\.now\(|\bperformance\.now\(|\bsetTimeout\(|\bsetInterval\(/.test(code)).map(([path]) => path), []);
});

test("each package has one place", () => {
  assert.deepEqual(offenders((path, target) => target === "express" && !inside(path, "server/http")), []);
  assert.deepEqual(offenders((path, target, typeOnly) => target === "ws" && !typeOnly && path !== "src/server/realtime/transport.ts"), []);
  const packages = new Set([...modules.values()].flatMap(({ imports }) => imports)
    .filter(({ isPackage, target }) => isPackage && !target.startsWith("node:")).map(({ target }) => target));
  assert.deepEqual([...packages].sort(), Object.keys(manifest.dependencies).sort(), "what runs is what package.json lists");
});

test("there is one way to start the server, with one HTTP server and one game transport", () => {
  assert.deepEqual(where(/\bcreateServer\(/g), ["src/server/application.ts"]);
  assert.deepEqual(where(/\bnew WebSocketServer\(/g), ["src/server/realtime/transport.ts"]);
  assert.deepEqual(where(/\bexpress\(\)/g), ["src/server/http/app.ts"]);
  assert.deepEqual(where(/\bnew GameOrchestrator\(/g), ["src/server/application.ts"]);
  assert.deepEqual(where(/\bawait createApplication\(/g), ["src/server/main.ts"]);
  const starts = Object.values(manifest.scripts).flatMap(script => script.match(/src\/\S+/g) ?? []);
  assert.deepEqual([...new Set(starts)], ["src/server/main.ts"]);
});

test("each part of a room has one writer, and server modules do not load each other in a circle", () => {
  const writers = {
    "match-runner": ["match", "activeMatch", "matchSeq", "finale", "rematch"],
    "room-start": ["waitTimer", "waitEndsAtMs", "countdownTimer", "countdownEndsAtMs", "mapVote"],
    "lobby-movement": ["lobby"],
    chat: ["chatLog", "chatCounter"],
  };
  for (const [writer, fields] of Object.entries(writers)) for (const field of fields) {
    const found = where(new RegExp(`(\\broom\\.${field} (\\?\\?)?= )|((\\+\\+|delete )room\\.${field}\\b(?!\\.))`, "g"));
    assert.deepEqual([...new Set(found)], [`src/server/${writer}.ts`], `room.${field}`);
  }
  for (const path of modules.keys()) {
    if (!inside(path, "server")) continue;
    const next = modules.get(path)!.imports.filter(({ typeOnly }) => !typeOnly).map(({ target }) => target);
    assert.ok(!reached(next, ({ typeOnly }) => !typeOnly).has(path), `${path} loads itself`);
  }
});
