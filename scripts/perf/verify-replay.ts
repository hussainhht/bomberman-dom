import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createReplay } from 'Rel3c';
import { authoritativeMatchSchema } from '../../src/client/replay/match-schema.js';
const directory = process.argv[2]!;
const raw = JSON.parse(await readFile(`${directory}/raw.json`, 'utf8'));
const recording = await readFile(`${directory}/recording.txt`, 'utf8');
const controller = createReplay({ recording, schema: authoritativeMatchSchema });
const expected = raw.data[0];
const checkpoints = new Map<number, any>(expected.checkpoints.map((point: any) => [point.message.seq, point.message]));
if (expected.endMessage) checkpoints.set(expected.endMessage.seq, expected.endMessage);
let checked = 0;
try {
  const clean = (value: unknown) => JSON.parse(JSON.stringify(value));
  assert.equal(controller.app.state.matchId, expected.startMessage.matchId);
  assert.deepEqual(clean(controller.app.state.players), expected.startMessage.payload.state.players);
  assert.deepEqual(controller.app.state.map.walls, expected.startMessage.payload.map.walls);
  while (controller.status.status !== 'complete' && controller.status.status !== 'diverged') {
    controller.step(1);
    const state = controller.app.state;
    const message = checkpoints.get(state.seq);
    if (!message) continue;
    for (const key of ['players', 'bombs', 'flames', 'powerups', 'warnings', 'outcome'] as const)
      assert.deepEqual(clean(state[key] ?? (key === 'outcome' ? null : {})), message.payload.state[key] ?? (key === 'outcome' ? null : {}), `${key} at ${message.matchTimeMs}`);
    assert.deepEqual(state.map.blocks, message.payload.state.blocks);
    assert.deepEqual(clean(state.transitions), message.payload.transitions ?? []);
    assert.equal(state.tick, message.tick); assert.equal(state.matchTimeMs, message.matchTimeMs);
    checked++;
  }
  assert.equal(controller.status.status, 'complete');
  assert.equal(checked, checkpoints.size, 'Replay must reproduce every saved authoritative checkpoint');
  if (expected.endMessage) assert.equal(controller.app.state.seq, expected.endMessage.seq);
  const result = { checked, position: controller.status.position, matchTimeMs: controller.app.state.matchTimeMs,
    finalAuthoritativeTimeMs: expected.endMessage?.matchTimeMs ?? null,
    fullMatch: !!expected.endMessage && controller.app.state.seq === expected.endMessage.seq };
  await writeFile(`${directory}/correctness.json`, JSON.stringify(result, null, 2)); console.log(result);
} finally { controller.dispose(); }
