import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  parseCommonMessage, isPlayerId, isRoomId, isMatchId,
  isCounterId, isMilliseconds, isSequence,
} from '../../src/shared/protocol/common.js';

type Fixtures = {
  envelopes: { name: string; text: string; expected: string }[];
  ids: { name: string; kind: string; value: string; valid: boolean }[];
};

const fixtures: Fixtures = JSON.parse(await readFile(new URL('../fixtures/contracts/common.json', import.meta.url), 'utf8'));

for (const fixture of fixtures.envelopes) {
  test(`common envelope: ${fixture.name}`, () => {
    const result = parseCommonMessage(fixture.text);
    assert.equal(result.ok ? 'ok' : result.kind, fixture.expected);
    if (result.ok) assert.deepEqual(result.message, JSON.parse(fixture.text));
  });
}

for (const fixture of fixtures.ids) {
  test(`approved ID: ${fixture.name}`, () => {
    const specific = ({ player: isPlayerId, room: isRoomId, match: isMatchId } as Record<string, (value: unknown) => boolean>)[fixture.kind];
    assert.equal(specific ? specific(fixture.value) : isCounterId(fixture.value, fixture.kind), fixture.valid);
  });
}

test('binary transport input is rejected instead of coerced to text', () => {
  assert.deepEqual(parseCommonMessage(new Uint8Array([123, 125])), { ok: false, kind: 'invalid_message' });
});

test('milliseconds preserve fractions while publication sequences are safe integers', () => {
  for (const value of [0, 16.666666666666668, 3000]) assert.equal(isMilliseconds(value), true);
  for (const value of [-1, NaN, Infinity, '3000', null]) assert.equal(isMilliseconds(value), false);
  for (const value of [0, 1, Number.MAX_SAFE_INTEGER]) assert.equal(isSequence(value), true);
  for (const value of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, Infinity, '1']) assert.equal(isSequence(value), false);
});
