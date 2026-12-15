import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_POOL, STARTER_STORAGE_KEY, isStarter, loadStarter, rollStarter, saveStarter } from './starter';

test('starter pool is the free breeds only (Mutt, Golden)', () => {
  assert.deepEqual([...STARTER_POOL], [0, 4]);
});

test('rollStarter maps the random range onto the pool, edges included', () => {
  assert.equal(rollStarter(() => 0), 0);
  assert.equal(rollStarter(() => 0.49), 0);
  assert.equal(rollStarter(() => 0.5), 4);
  assert.equal(rollStarter(() => 0.999999), 4);
  assert.equal(rollStarter(() => 1), 4); // out-of-contract rand stays in range
});

test('isStarter rejects paid breeds and junk', () => {
  assert.ok(isStarter(0));
  assert.ok(isStarter(4));
  for (const v of [1, 2, 3, 5, -1, NaN, '0', null]) assert.equal(isStarter(v), false);
});

test('save/load round-trips and ignores tampered values', () => {
  const m = new Map<string, string>();
  const st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  assert.equal(loadStarter(st), null);
  saveStarter(4, st);
  assert.equal(loadStarter(st), 4);
  m.set(STARTER_STORAGE_KEY, '3'); // someone edits localStorage to a paid breed
  assert.equal(loadStarter(st), null);
  m.set(STARTER_STORAGE_KEY, '');
  assert.equal(loadStarter(st), null);
});
