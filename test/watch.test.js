import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWatcher } from '../lib/watch.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function setup(over = {}) {
  const n = { content: 0, tasks: 0, team: 0 };
  const data = { content: [1], tasks: [], team: ['t'] };
  const reader = (k) => async () => { n[k]++; if (data[k] instanceof Error) throw data[k]; return data[k]; };
  const w = createWatcher({ content: reader('content'), tasks: reader('tasks'), team: reader('team') }, { interval: 10, teamInterval: 1000, ...over });
  return { w, n, data };
}
const listen = (w, opts) => { const got = []; return { got, stop: w.subscribe((e, d) => got.push([e, d]), opts) }; };
const of = (got, name) => got.filter(([e]) => e === name).map(([, d]) => d);

test('tidak membaca apa pun tanpa pendengar, dan berhenti saat pendengar terakhir pergi', async () => {
  const { w, n } = setup();
  await sleep(30);
  assert.equal(n.content, 0);
  const a = listen(w);
  await sleep(40);
  a.stop();
  await sleep(20);
  const before = n.content;
  await sleep(40);
  assert.equal(n.content, before);
});

test('hanya mengirim bila berubah; pendengar baru langsung dapat data terakhir', async () => {
  const { w, data } = setup();
  const a = listen(w);
  await sleep(50);
  assert.deepEqual(of(a.got, 'content'), [[1]]);
  data.content = [2];
  await sleep(50);
  assert.deepEqual(of(a.got, 'content'), [[1], [2]]);
  const b = listen(w);
  assert.deepEqual(of(b.got, 'content'), [[2]]);
  a.stop(); b.stop();
});

test('tim hanya dibaca bila diminta, dan poke() membacanya ulang segera', async () => {
  const { w, n, data } = setup();
  const a = listen(w);
  await sleep(40);
  assert.equal(n.team, 0);
  const b = listen(w, { team: true });
  await sleep(40);
  assert.equal(n.team, 1);
  data.team = ['baru'];
  w.poke();
  await sleep(40);
  assert.deepEqual(of(b.got, 'team'), [['t'], ['baru']]);
  assert.deepEqual(of(a.got, 'team'), []);
  a.stop(); b.stop();
});

test('satu sumber gagal dilaporkan lalu dicabut saat pulih; sumber lain tetap jalan', async () => {
  const { w, data } = setup();
  data.tasks = new Error('x');
  const a = listen(w);
  await sleep(50);
  assert.deepEqual(of(a.got, 'problem'), [['tasks']]);
  assert.deepEqual(of(a.got, 'content'), [[1]]);
  data.tasks = [];
  await sleep(50);
  assert.deepEqual(of(a.got, 'problem'), [['tasks'], []]);
  a.stop();
});
