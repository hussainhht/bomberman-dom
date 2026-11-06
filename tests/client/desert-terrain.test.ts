import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from 'Rel3c';
import { selectMapPieces,wallsFromEntities } from '../../src/client/arena/map-pieces.js';
import { createMatch } from '../../src/game/match.js';
import { createMatchStateFromStart } from '../../src/client/replay/match-schema.js';
import { matchStateToEntities } from '../../src/client/replay/view.js';
import { AuthoritativeMatchConsumer } from '../../src/client/arena/match-consumer.js';
import { clientAppSchema,initialClientAppState } from '../../src/client/state.js';

const match=createMatch({matchId:'terrain-test',mapId:'desert_rv',roster:[],seeds:{map:42,drops:1}});
const payload={map:match.map,state:{players:match.players,blocks:match.blocks}};
const state=createMatchStateFromStart(match.matchId,0,0,0,payload);
const entities=matchStateToEntities(state);

test('live authoritative walls and offline replay choose the same final map pieces',()=>{
  const consumer=new AuthoritativeMatchConsumer({localPlayerId:''});
  consumer.applyGameStart(match.matchId,0,0,0,payload);
  const live=consumer.getMapPresentation();
  assert.equal(selectMapPieces(live.settingId),'desert_rv');
  assert.equal(selectMapPieces(state.map.settingId),'desert_rv');
  assert.equal(selectMapPieces('super_meth_lab'),'super_meth_lab');
  assert.deepEqual(wallsFromEntities(consumer.getSceneEntities(),live.columns,live.rows),match.map.walls);
  assert.deepEqual(wallsFromEntities(entities,state.map.columns,state.map.rows),match.map.walls);
  consumer.clear();
  assert.equal(consumer.getMapPresentation().settingId,'super_meth_lab');
});
test('map presentation state changes transactionally and rejects invalid dimensions',()=>{
  const app=createApp({initialState:initialClientAppState(),schema:clientAppSchema});
  app.actions.setArenaMap({settingId:'desert_rv',columns:13,rows:11});
  assert.equal(app.state.arenaMap.settingId,'desert_rv');
  assert.throws(()=>app.actions.setArenaMap({settingId:'desert_rv',columns:0,rows:11}));
  app.actions.setArenaMap({settingId:'super_meth_lab',columns:13,rows:11});
  assert.equal(app.state.arenaMap.settingId,'super_meth_lab');
  app.dispose();
});
