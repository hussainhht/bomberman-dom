import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp, createReplay, type DeepReadonly } from 'Rel3c';
import { createMatch, stepMatch, getMatchSnapshot, type MatchState } from '../../src/game/match.js';
import { authoritativeMatchSchema, createMatchPatch, createMatchStateFromStart, type AuthoritativeMatchState } from '../../src/client/replay/match-schema.js';
import type { GameUpdatePayload } from '../../src/shared/protocol/match.js';
import { RECORDING_POLICY } from '../../src/client/replay/types.js';

/** The state has to hold exactly what the full publication says, in the same order. */
function assertWhole(app: { readonly state: DeepReadonly<AuthoritativeMatchState> }, match: MatchState, seq: number, { state, transitions }: GameUpdatePayload): void {
  const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
  const expected = { ...createMatchStateFromStart(match.matchId, seq, match.tick, match.matchTimeMs, { map: match.map, state }), transitions: transitions ?? [] };
  assert.deepEqual(plain(app.state), plain(expected), `publication ${seq}`);
  for (const key of ['players', 'bombs', 'flames', 'powerups', 'warnings', 'effects'] as const) {
    assert.deepEqual(Object.keys(app.state[key] ?? {}), Object.keys(expected[key] ?? {}), `order of ${key} at publication ${seq}`);
  }
  assert.deepEqual(Object.keys(app.state.map.blocks), Object.keys(expected.map.blocks));
}

test('lossless patches reproduce the full snapshots and replay every real-rule publication', () => {
  let match = createMatch({ matchId: 'delta', mapSize: 15, roster: Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, nickname: `Player${i}` })) });
  const initial = createMatchStateFromStart(match.matchId, 0, 0, 0, { map: match.map, state: getMatchSnapshot(match) });
  const compact = createApp({ schema: authoritativeMatchSchema, initialState: initial });
  compact.startRecording(RECORDING_POLICY);
  const snapshots: string[] = [];
  let seq = 0;
  try {
    const apply = (payload: GameUpdatePayload) => {
      const metadata = { seq: ++seq, tick: match.tick, matchTimeMs: match.matchTimeMs };
      compact.actions.patchMatch({ ...metadata, patch: createMatchPatch(compact.state, payload) });
      assertWhole(compact, match, seq, payload);
      snapshots.push(compact.snapshot());
    };
    for (let tick = 1; tick <= 300; tick++) {
      const result = stepMatch(match, { tick, inputs: tick === 60 ? Object.keys(match.players).map(playerId => ({ kind: 'bomb' as const, playerId, requestId: `bomb_${playerId}` })) : [] });
      match = result.state;
      if (tick % 3 === 0 || result.transitions.length) apply({ state: getMatchSnapshot(match), transitions: result.transitions });
    }
    // Appearance/collection, field removal, empty collections and key ordering
    // are supplied DTO cases, separate from the real-rule sequence above.
    const snapshot = getMatchSnapshot(match);
    apply({ state: { ...snapshot, powerups: { item: { id: 'item', kind: 'speed', skin: 'meth', x: 2, y: 1 } } } });
    apply({ state: { ...snapshot, players: Object.fromEntries(Object.entries(snapshot.players).reverse().map(([id, p]) => [id, { ...p, speedLevel: 1, collectedUpgrades: ['speed'], path: [{ x: 1, y: 1 }, { x: 2, y: 1 }] }])),
      powerups: { item: { id: 'item', kind: 'speed', x: 2, y: 1 } } } });
    apply({ state: { ...snapshot, bombs: {}, flames: {}, powerups: {}, warnings: {}, blocks: {} }, transitions: [] });
    compact.stopRecording();
    const replay = createReplay({ recording: compact.exportRecording(), schema: authoritativeMatchSchema });
    try {
      for (const expected of snapshots) { replay.step(1); assert.equal(replay.app.snapshot(), expected); }
      assert.equal(replay.status.status, 'complete');
    } finally { replay.dispose(); }
  } finally { compact.dispose(); }
});

test('unchanged publications retain metadata roots and malformed patch operations reject transactionally', () => {
  const match = createMatch({ matchId: 'empty-delta', roster: [] });
  const app = createApp({ schema: authoritativeMatchSchema, initialState: createMatchStateFromStart(match.matchId, 0, 0, 0, { map: match.map, state: getMatchSnapshot(match) }) });
  try {
    app.actions.patchMatch({ seq: 1, tick: 3, matchTimeMs: 50, patch: {} });
    assert.equal(app.state.seq, 1); assert.equal(app.state.matchTimeMs, 50);
    const before = app.snapshot();
    assert.throws(() => app.actions.patchMatch({ seq: 2, tick: 6, matchTimeMs: 100,
      patch: { blocks: { changed: { invalid: { set: {}, order: ['missing'] } } } } }));
    assert.equal(app.snapshot(), before);
  } finally { app.dispose(); }
});

test('real-rule pickup collection, chain reactions, elimination and winner replay exactly', () => {
  let match = createMatch({ matchId: 'delta-chain-pickup', mapSize: 15, seeds: { map: 55 },
    roster: Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, nickname: `Player${i}` })) });
  // Deterministic rule fixture: three exposed players and one safe survivor.
  for (let i = 0; i < 3; i++) Object.assign(match.players[`p${i}`]!, { x: i + 1.5, y: 1.5, lives: 1 });
  for (const [id, block] of Object.entries(match.blocks)) if (block.y === 1 && block.x <= 3) delete match.blocks[id];
  match.pickups.speed = { id: 'speed', x: 3, y: 1, kind: 'speed' };
  const initial = createMatchStateFromStart(match.matchId, 1, 0, 0, { map: match.map, state: getMatchSnapshot(match) });
  const compact = createApp({ schema: authoritativeMatchSchema, initialState: initial });
  compact.startRecording(RECORDING_POLICY);
  const snapshots: string[] = [];
  let seq = 1;
  const capture = (payload: GameUpdatePayload) => {
    const metadata = { seq: ++seq, tick: match.tick, matchTimeMs: match.matchTimeMs };
    compact.actions.patchMatch({ ...metadata, patch: createMatchPatch(compact.state, payload) });
    assertWhole(compact, match, seq, payload);
    snapshots.push(compact.snapshot());
  };
  try {
    let result = stepMatch(match, { tick: 1, inputs: ['p0', 'p1'].map(playerId => ({ kind: 'bomb' as const, playerId, requestId: playerId })) });
    match = result.state;
    assert.equal(match.players.p2!.speedLevel, 1);
    assert.ok(result.transitions.some(t => t.kind === 'pickup_collected'));
    capture({ state: getMatchSnapshot(match), transitions: result.transitions });
    Object.values(match.bombs).find(b => b.ownerPlayerId === 'p0')!.explodeAtMs = 100;
    result = stepMatch(match, { tick: 6, inputs: [] });
    match = result.state;
    assert.equal(result.transitions.filter(t => t.kind === 'detonation').length, 2);
    assert.equal(match.players.p0!.eliminated, true);
    assert.equal(match.players.p1!.eliminated, true);
    assert.equal(match.players.p2!.eliminated, true);
    assert.equal(match.outcome?.winnerPlayerId, 'p3');
    capture({ state: getMatchSnapshot(match), transitions: result.transitions });
    compact.stopRecording();
    const replay = createReplay({ recording: compact.exportRecording(), schema: authoritativeMatchSchema });
    try {
      for (const expected of snapshots) { replay.step(1); assert.equal(replay.app.snapshot(), expected); }
      assert.equal(replay.status.status, 'complete');
    } finally { replay.dispose(); }
  } finally { compact.dispose(); }
});
