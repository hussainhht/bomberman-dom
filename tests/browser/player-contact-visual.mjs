// Exercise the running game through ordinary room admission and trusted keys.
// No server state, terrain, spawn positions or speed levels are injected.
import { voteForMap } from "./vote.js";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const option = (name, fallback) => process.argv.find(arg => arg.startsWith("--" + name + "="))?.split("=")[1] ?? fallback;
const origin = option("origin", "http://127.0.0.1:5173");
let map = option("map", "super_meth_lab");
const count = Number(option("players", "3"));
const before = process.argv.includes("--before");
const engine = option("browser", "chromium");
const label = option("label", before ? "before" : "after");
const debug = process.argv.includes("--hitboxes");
const measureFrames = process.argv.includes("--measure-frames");
const size = 11;
const expected = 0.7;
const output = resolve("test-results/contact-visual", [label, engine, count, map].join("-"));
const modulePath = process.env.BROWSER_AUTOMATION_MODULE ?? "playwright";
const automation = await import(isAbsolute(modulePath) ? pathToFileURL(modulePath).href : modulePath);
const executablePath = engine === "firefox" ? process.env.FIREFOX_EXECUTABLE : process.env.CHROME_EXECUTABLE;
const browser = await automation[engine].launch({ executablePath });
const clients = [];
const errors = [];
const evidence = {};
let phase = "admission";
const wait = ms => new Promise(done => setTimeout(done, ms));
async function until(condition, label, timeout = 18000) {
  const deadline = performance.now() + timeout;
  while (performance.now() < deadline) {
    const value = await condition();
    if (value) return value;
    await wait(20);
  }
  throw new Error("Timed out waiting for " + label);
}

await mkdir(output, { recursive: true });
try {
  for (const name of ["Heisenberg", "Pinkman", "Fring", "Schrader"].slice(0, count)) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const peer = { name, context, page, received: [], sent: [] };
    clients.push(peer);
    page.on("pageerror", error => errors.push(error.message));
    page.on("websocket", socket => {
      if (!socket.url().endsWith("/ws")) return;
      for (const [event, rows] of [["framereceived", peer.received], ["framesent", peer.sent]]) {
        socket.on(event, ({ payload }) => rows.push(JSON.parse(payload.toString())));
      }
    });
    if (engine === "chromium") {
      const session = await context.newCDPSession(page);
      await session.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    }
  }
  const [host, lower, upper] = clients;
  const guest = upper ?? lower;
  const board = peer => peer.page.locator("#match-arena");
  const shot = (name, peer = host) => peer.page.screenshot({ path: resolve(output, name + ".png"), timeout: 45000 });
  const world = () => host.received.findLast(m => m.type === "game:update" || m.type === "game:end")?.payload.state;
  const player = peer => world()?.players[peer.id];
  const latest = () => host.received.findLast(m => m.type === "game:update" || m.type === "game:end");
  const pair = () => [player(host), player(guest)];
  const direction = (axis, positive) => axis === "x" ? positive ? "ArrowRight" : "ArrowLeft" : positive ? "ArrowDown" : "ArrowUp";
  const moveIntent = key => ({ ArrowRight: "right", ArrowLeft: "left", ArrowDown: "down", ArrowUp: "up" })[key];
  const focus = async peer => { await peer.page.bringToFront(); await board(peer).focus(); };
  const hold = async (peer, key) => {
    const marker = peer.sent.length;
    await peer.page.keyboard.down(key);
    return until(() => peer.sent.slice(marker).find(m => m.type === "player:move" && m.payload.direction === moveIntent(key)), peer.name + " " + key + " intention", 8000);
  };
  const confirmStop = async (peer, marker) => {
    const stop = await until(() => peer.sent.slice(marker).find(m => m.type === "player:move" && m.payload.direction === "none"), peer.name + " stop intention");
    await until(() => player(peer)?.ackSeq >= stop.payload.inputSeq, peer.name + " stop confirmation");
  };
  const release = async (peer, key) => {
    const marker = peer.sent.length;
    await peer.page.keyboard.up(key);
    await confirmStop(peer, marker);
  };
  const go = async (peer, axis, target) => {
    await focus(peer);
    for (let retry = 0; retry < 20; retry++) {
      const current = player(peer);
      const error = target - current[axis];
      if (Math.abs(error) <= 0.18) return;
      // Cap each trusted key press, then use the next confirmed stop as the
      // starting position. This avoids chasing a stale snapshot past a turn.
      const marker = peer.sent.length;
      const duration = Math.min(360, Math.round((Math.abs(error) - 0.07) * 1000 / current.speedTilesPerSecond));
      await peer.page.keyboard.press(direction(axis, error > 0), { delay: duration });
      await confirmStop(peer, marker);
    }
    assert.ok(Math.abs(player(peer)[axis] - target) <= 0.22, peer.name + " stops near turn");
  };
  const bomb = async (peer, axis, retreat, cell) => {
    await focus(peer);
    const mark = host.received.length;
    await peer.page.keyboard.press("Space");
    const placed = await until(() => host.received.slice(mark).filter(m => m.type === "game:update")
      .flatMap(m => Object.values(m.payload.state.bombs)).find(b => b.ownerPlayerId === peer.id), "placed bomb");
    assert.equal(Math.abs(placed.x - cell[0]) + Math.abs(placed.y - cell[1]), 1, "bomb is adjacent to its target block");
    await go(peer, axis, retreat);
    await until(() => !Object.values(world().blocks).some(b => b.x === cell[0] && b.y === cell[1]) &&
      !world().bombs[placed.id] && !Object.values(world().flames).some(f => f.cells.some(c => c.x === cell[0] && c.y === cell[1])),
    "cleared block " + cell.join(","));
    assert.equal(player(peer).lives, 3, "normal escape route");
  };
  const readPresentation = async (root = "#match-arena", peer = host) => peer.page.evaluate(({ root, ids }) => {
    const scope = document.querySelector(root);
    const matrix = node => new DOMMatrix(node.style.transform);
    const box = node => {
      if (!node) return null;
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height };
    };
    const worldRect = scope.querySelector(".tile").getBoundingClientRect();
    return { tile: worldRect.width, origin: { x: worldRect.x, y: worldRect.y }, rows: ids.map(id => {
      const node = scope.querySelector('[data-entity="' + id + '"]');
      const tag = scope.querySelector('[data-player-label="' + id + '"]');
      const art = node.querySelector(".player-sprite");
      const m = matrix(node);
      const sprite = getComputedStyle(art);
      return { id, x: (m.m41 - 280 + 24) / 44, y: (m.m42 - 92 + 56) / 44, frame: box(art),
        shadow: box(node.querySelector(".player-shadow")), tag: box(tag), facing: sprite.backgroundPosition,
        anchor: box(node.querySelector(".ground-anchor")),
        asset: sprite.backgroundImage === "none" ? getComputedStyle(art,"::before").backgroundImage : sprite.backgroundImage,
        contact: box(scope.querySelector('[data-hitbox="' + id + '"]')), terrain: box(scope.querySelector('[data-terrain-hitbox="' + id + '"]')) };
    }) };
  }, { root, ids: [host.id, guest.id] });
  const measure = async (name, photo = true) => {
    const [a,b] = pair();
    const data = await readPresentation();
    const [r,s] = data.rows;
    const overlap = (u,v) => u && v ? Math.max(0, Math.min(u.x+u.width,v.x+v.width)-Math.max(u.x,v.x)) *
      Math.max(0, Math.min(u.y+u.height,v.y+v.height)-Math.max(u.y,v.y)) : null;
    evidence[name] = { seq: latest().seq, authority: [a,b].map(({x,y, speedTilesPerSecond}) => ({x,y,speedTilesPerSecond})),
      presented: data, tagOverlap: overlap(r.tag,s.tag), shadowOverlap: overlap(r.shadow,s.shadow) };
    if (photo) await shot(name);
    return evidence[name];
  };
  const aligned = (axis, floor = expected) => {
    const [a,b] = pair();
    return Math.abs(Math.abs(a[axis]-b[axis])-floor)<1e-6;
  };
  const settledDisplay = async axis => until(async () => {
    const {rows:[a,b]} = await readPresentation();
    return Math.abs(Math.abs(a[axis]-b[axis])-expected)<0.04;
  }, "rendered contact along " + axis);
  const checkContact = async (name, axis) => {
    await until(() => aligned(axis), name + " authority");
    await settledDisplay(axis);
    const value = await measure(name);
    assert.equal(value.tagOverlap, 0, "nickname labels have distinct rectangles");
    assert.equal(value.shadowOverlap, 0, "ground shadows have distinct rectangles");
    const { tile, origin, rows } = value.presented;
    for (const row of rows) {
      assert.ok(Math.abs(row.frame.width / tile - 48 * 0.72 / 44) < 0.002);
      assert.ok(Math.abs(row.anchor.x + row.anchor.width / 2 - origin.x - row.x * tile) < 0.02);
      assert.ok(Math.abs(row.anchor.y + row.anchor.height / 2 - origin.y - row.y * tile) < 0.02);
    }
    return value;
  };
  const sampleFrames = () => host.page.evaluate(async () => {
    const frames = [];
    let previous = await new Promise(requestAnimationFrame);
    for (let i = 0; i < 120; i++) {
      const next = await new Promise(requestAnimationFrame);
      frames.push(next - previous);
      previous = next;
    }
    const mean = frames.reduce((sum, interval) => sum + interval, 0) / frames.length;
    frames.sort((a,b) => a-b);
    return { frames: frames.length, fps: 1000/mean, p95Ms: frames[113], slowFrames: frames.filter(ms=>ms>25).length };
  });

  await Promise.all(clients.map(async peer => {
    await peer.page.goto(origin, { waitUntil: "domcontentloaded" });
    await peer.page.locator("#nickname-input").fill(peer.name);
  }));
  await host.page.getByRole("button", { name: "Create Lobby", exact: true }).click();
  await host.page.locator("#mode-card-classic").click();
  const code = await host.page.locator(".room-code-value").textContent();
  await host.page.getByRole("button", { name: size + "×" + size, exact: true }).click();
  await until(() => host.received.findLast(m => m.type === "room:update")?.payload.mapSize === size, "map size");
  for (const peer of clients.slice(1)) {
    await peer.page.locator("#room-code-input").fill(code);
    await peer.page.getByRole("button", { name: "Join Code", exact: true }).click();
    await peer.page.locator(".room-code-value").waitFor();
  }
  // Four start at once. Fewer press Ready instead of sitting out the one minute wait.
  if (count < 4) for (const peer of clients) {
    await peer.page.bringToFront();
    await peer.page.locator(".lobby-ready-button").click();
  }
  await host.page.bringToFront();
  map = await voteForMap(host.page, map);
  const start = await until(() => host.received.find(m => m.type === "game:start"), "normal match start", 45000);
  assert.equal(start.payload.map.settingId, map);
  assert.equal(start.payload.map.columns, size);
  assert.equal(Object.keys(start.payload.state.players).length, count);
  for (const client of clients) client.id = Object.values(start.payload.state.players).find(p => p.nickname === client.name).id;
  await Promise.all(clients.map(peer => board(peer).waitFor()));
  await until(world, "first combat update");
  if (!before && !measureFrames) await host.page.evaluate(() => {
    const sample = { frames: 0, minimum: 10, invalid: 0, handle: 0 };
    const readFrame = () => {
      const centers = Array.from(document.querySelectorAll("#match-arena .entity-layer .player:not(.eliminated)"),
        node => new DOMMatrix(node.style.transform));
      if (centers.length > 1) sample.frames++;
      for (const [i, a] of centers.entries()) for (const b of centers.slice(i + 1)) {
        const gap = Math.max(Math.abs(a.m41 - b.m41), Math.abs(a.m42 - b.m42)) / 44;
        sample.minimum = Math.min(gap, sample.minimum);
        if (gap < 0.69998) sample.invalid++;
      }
      sample.handle = requestAnimationFrame(readFrame);
    };
    sample.handle = requestAnimationFrame(readFrame);
    window.contactSample = sample;
  });

  phase = "normal routes and bombs";
  assert.equal(Math.floor(player(host).x), 1);
  // Two-player spawns are diagonal. The right edge has three consecutive
  // seeded blocks. Clear each from the cell below with a normal bomb and escape.
  if (Math.floor(player(guest).y) === 9) {
    for (const row of [6, 5, 4]) {
      await go(guest, "y", row + 1.5);
      await bomb(guest, "y", row + 3.6, [9,row]);
    }
    await go(guest, "y", 1.5);
  }
  assert.equal(Math.floor(player(guest).y), 1);
  await go(host,"x",4.5);
  await bomb(host,"x",2.3,[5,1]);
  await go(guest,"x",7.5);
  await bomb(guest,"x",9.5,[6,1]);
  await go(guest,"x",6.55);
  await go(host,"x",4.1);
  await focus(host);
  if (debug) {
    await host.page.keyboard.press("KeyH");
    await board(host).locator(".hitbox-layer").waitFor();
  }
  phase = "horizontal contact";
  const mark = host.received.length;
  const approachX = player(host).x;
  await hold(host,"ArrowRight");
  await until(() => player(host).x >= approachX + 0.18, "player approaches the blocker");
  await measure("01-approach");
  if (before) {
    // Record the legacy pass-through if this browser is connected to a stale backend.
    await until(() => Math.abs(player(host).x-player(guest).x) < 0.23 || aligned("x"), "legacy contact");
    if (aligned("x")) await settledDisplay("x");
    else {
      await release(host,"ArrowRight");
      await until(async () => {
        const { rows: [a,b] } = await readPresentation();
        return Math.abs(a.x-b.x)<0.35;
      }, "legacy displayed overlap");
    }
    await measure("02-contact");
    if (measureFrames) evidence.frameSample = await sampleFrames();
    if (!aligned("x")) await hold(host,"ArrowRight");
    await wait(780);
    await measure("03-held-later");
    evidence.closestAuthority = Math.min(...host.received.slice(mark).filter(m=>m.type==="game:update").map(m=>
      Math.abs(m.payload.state.players[host.id].x - m.payload.state.players[guest.id].x)));
    await release(host,"ArrowRight");
  } else {
    const stationary = await checkContact("02-stationary-contact","x");
    if(debug) {
      const {tile,rows} = stationary.presented;
      for (const p of rows) {
        assert.ok(Math.abs(p.contact.width/tile - expected)<0.002);
        assert.ok(Math.abs(p.terrain.width/tile - 0.5)<0.002);
      }
      await host.page.keyboard.press("KeyH");
    }
    if (measureFrames) evidence.frameSample = await sampleFrames();
    const [edge, obstacle] = pair();
    await wait(350);
    assert.equal(player(host).x, edge.x);
    assert.equal(player(guest).x, obstacle.x);
    await release(host,"ArrowRight");
    await go(host,"x",4.2);
    await go(guest,"x",6.5);
    await focus(host);
    await measure("03-separated");
    phase = "head-on";
    if (engine === "chromium") {
      await host.page.locator("#match-arena").focus();
      await guest.page.locator("#match-arena").focus();
      await Promise.all([hold(host,"ArrowRight"),hold(guest,"ArrowLeft")]);
      await checkContact("04-head-on","x");
      await Promise.all([release(host,"ArrowRight"),release(guest,"ArrowLeft")]);
    }
    phase = "side-by-side";
    await go(guest,"x",7.1);
    await go(host,"x",4.2);
    await focus(host);
    await hold(host,"ArrowRight");
    await checkContact("04-side-by-side","x");
    await release(host,"ArrowRight");
    phase = "vertical lane";
    await go(host,"x",3.5);
    await go(host,"y",2.55);
    await go(guest,"x",3.5);
    await focus(guest);
    await hold(guest,"ArrowDown");
    await until(() => aligned("y"), "vertical contact");
    await settledDisplay("y");
    const vertical = await measure("05-vertical",true);
    assert.equal(vertical.tagOverlap,0);
    await release(guest,"ArrowDown");
    await go(host,"y",3.55);
    await focus(host);
    await measure("06-narrow-corridor");
    if (engine === "chromium") {
      phase = "perpendicular approach";
      await go(host,"x",4.6);
      await go(guest,"y",1.5);
      await focus(guest);
      await hold(guest,"ArrowDown");
      await until(() => player(guest).y >= 2.25, "guest nears intersection");
      await host.page.locator("#match-arena").focus();
      await hold(host,"ArrowLeft");
      await until(() => aligned("x") || aligned("y"), "perpendicular contact");
      await measure("07-perpendicular");
      await Promise.all([release(host,"ArrowLeft"),release(guest,"ArrowDown")]);
    }
    for (const message of host.received.filter(m => m.type === "game:update")) {
      const players = Object.values(message.payload.state.players).filter(p => !p.eliminated);
      for (const [i,a] of players.entries()) for (const b of players.slice(i+1)) {
        assert.ok(Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y)) >= expected - 1e-8, "authority stays separated at tick " + message.tick);
      }
    }
    for (const peer of clients.slice(1)) {
      const bySequence = new Map(peer.received.filter(m=>m.type==="game:update").map(m=>[m.seq,m]));
      const sample = bySequence.get(stationary.seq);
      assert.deepEqual(sample?.payload.state.players, host.received.find(m=>m.type==="game:update"&&m.seq===stationary.seq)?.payload.state.players);
    }
    if (!measureFrames) {
      evidence.renderedFrames = await host.page.evaluate(() => {
        const { frames, minimum, invalid, handle } = window.contactSample;
        cancelAnimationFrame(handle);
        return { frames, minimum, invalid };
      });
      assert.ok(evidence.renderedFrames.frames > 0);
      assert.equal(evidence.renderedFrames.invalid, 0, "no displayed movement bodies overlap");
    }
    phase = "offline replay";
    for (const peer of clients.slice(1)) await peer.context.close();
    await until(() => latest()?.type==="game:end", "final result");
    const watch = host.page.locator(".watch-replay-btn");
    await until(() => watch.isEnabled(), "completed capture", 90000);
    await host.context.setOffline(true);
    await watch.click();
    const play = host.page.locator(".replay-play-btn");
    await until(async () => await play.getAttribute("aria-disabled")!=="true", "replay preparation", 90000);
    await play.click();
    const captured = stationary.authority;
    const matching = await until(async () => {
      const replay = await readPresentation(".replay-overlay .arena");
      return replay.rows.every((row, i) => Math.abs(row.x - captured[i].x)<0.025 && Math.abs(row.y-captured[i].y)<0.025) && replay;
    }, "recorded contact", 90000);
    evidence.replay = matching;
    await shot("08-offline-replay");
  }
  assert.deepEqual(errors, []);
  await writeFile(resolve(output,"summary.json"), JSON.stringify({origin,map,count,engine,version:browser.version(),evidence},null,2));
  console.log(JSON.stringify({origin,map,count,engine,before,closest:evidence.closestAuthority,phases:Object.keys(evidence),output}));
} catch (error) {
  await writeFile(resolve(output,"failure.json"),JSON.stringify({phase,evidence, errors,
    recent:clients.map(peer=>({name:peer.name, sent:peer.sent.filter(m=>m.type==="player:move"||m.type==="player:bomb").slice(-12),
      last:peer.received.findLast(m=>m.type==="game:update"||m.type==="game:end")?.payload.state.players[peer.id]}))},null,2));
  console.error("Failed during " + phase);
  throw error;
} finally {
  await browser.close();
}
