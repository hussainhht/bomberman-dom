import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from 'Rel3c';
import { clientAppSchema, initialClientAppState } from '../../src/client/state.js';
import { createFixture } from '../../src/client/arena/fixture.js';
import { createWallPieceSelector } from '../../src/client/arena/map-pieces.js';
import { sceneFrameChanges } from '../../src/client/arena/scene-equality.js';

test('scene updates preserve static entries while applying movement, life, pickup and removal changes', () => {
  const app = createApp({ schema: clientAppSchema, initialState: initialClientAppState() });
  try {
    const scene = createFixture('four').entities;
    app.actions.syncSceneEntities(scene);
    const wall = app.state.sceneEntities[0];
    let staticNotifications = 0;
    app.observe(state => state.sceneEntities[0], () => staticNotifications++);
    const moved = scene.map(entity => entity.kind === 'player' ? { ...entity, x: entity.x + .1, lives: 2,
      upgrades: { bombCapacity: 2, placedBombs: 1, flameRange: 2, speedLevel: 1 } } : { ...entity });
    moved.push({ id: 'pickup', kind: 'pickup', pickup: 'speed', x: 2.5, y: 2.5 });
    app.actions.syncSceneEntities(moved);
    assert.equal(app.state.sceneEntities[0], wall);
    assert.equal(staticNotifications, 0);
    assert.deepEqual(JSON.parse(JSON.stringify(app.state.sceneEntities)), moved);
    app.actions.syncSceneEntities(moved.slice(1).reverse());
    assert.deepEqual(JSON.parse(JSON.stringify(app.state.sceneEntities)), moved.slice(1).reverse());
    app.actions.syncSceneEntities([]);
    assert.equal(app.state.sceneEntities.length, 0);
  } finally { app.dispose(); }
});

test('wall pieces reuse bindings for equal geometry and update for a new map or wall layout', () => {
  const select = createWallPieceSelector();
  const walls = ['#####', '#.#.#', '#####'];
  const before = select(walls, 'desert_rv');
  assert.equal(select([...walls], 'desert_rv'), before);
  assert.equal(before.length, 1);
  const lab = select(walls, 'super_meth_lab');
  assert.notEqual(lab, before);
  assert.ok(lab[0]?.src.includes('super_meth_lab'));
  const changed = select(['#####', '#...#', '#####'], 'super_meth_lab');
  assert.equal(changed.length, 0);
});

test('sparse display frames keep static records out of actions without losing reorder/removal or nested upgrades', () => {
  const app = createApp({ schema: clientAppSchema, initialState: initialClientAppState() });
  const first = createFixture('four').entities;
  try {
    app.actions.patchSceneEntities(sceneFrameChanges([], first)!);
    const playerIndex = first.findIndex(entity => entity.kind === 'player');
    let membershipChanges = 0;
    app.observe(state => state.sceneEntities.map(entity => entity.id).join(','), () => membershipChanges++);
    let movementChanges = 0;
    app.observe(state => state.sceneEntities[playerIndex]?.x, () => movementChanges++);
    assert.equal(sceneFrameChanges(first, first.map(e => ({ ...e }))), null);
    const next = first.map(entity => entity.kind === 'player' ? { ...entity, x: entity.x + .2,
      upgrades: { bombCapacity: 3, placedBombs: 2, flameRange: 4, speedLevel: 2 } } : { ...entity });
    const changes = sceneFrameChanges(first, next)!;
    assert.equal(changes.updates.length, 4);
    app.actions.patchSceneEntities(changes);
    assert.equal(membershipChanges, 0);
    assert.equal(movementChanges, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(app.state.sceneEntities)), next);
    const reordered = next.slice(1).reverse();
    app.actions.patchSceneEntities(sceneFrameChanges(next, reordered)!);
    assert.equal(membershipChanges, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(app.state.sceneEntities)), reordered);
    app.actions.patchSceneEntities(sceneFrameChanges(reordered, [])!);
    assert.equal(app.state.sceneEntities.length, 0);
    assert.throws(() => app.actions.patchSceneEntities({ length: 0, updates: [{ index: 0, entity: first[0]! }] }));
  } finally { app.dispose(); }
});
