import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listTeam, hermes } from '../lib/hermes.js';

// Bentuk asli keluaran `hermes profile show`
const show = (name, model, gateway) => `
Profile: ${name}
Path:    /x/${name}
Model:   ${model}
Gateway: ${gateway}
Skills:  10
.env:    exists
`;
const assignees = JSON.stringify([{ name: 'produser', counts: { running: 1, done: 2 } }]);
const fake = (over = {}) => async (args) => {
  const key = args.join(' ');
  if (key in over) return over[key]();
  if (args[0] === 'kanban') return assignees;
  if (args.includes('get')) return '"medium"';
  return show(args[2], 'claude-x (anthropic)', 'running');
};

test('enam divisi dengan model, provider, gateway, dan jumlah tugas', async () => {
  const team = await listTeam(fake());
  assert.deepEqual(team.map((t) => t.profile), ['produser', 'penjadwal', 'copywriter', 'factchecker', 'illustrator', 'produksi']);
  const { role, ...produser } = team[0];
  assert.ok(role);
  assert.deepEqual(produser, { profile: 'produser', model: 'claude-x', provider: 'anthropic', gateway: 'running', effort: 'medium', tasks: { running: 1, done: 2 }, error: null });
  assert.deepEqual(team[1].tasks, {});
});

test('satu profile gagal tidak menjatuhkan yang lain', async () => {
  const team = await listTeam(fake({ 'profile show copywriter': () => Promise.reject(new Error('boom')) }));
  assert.equal(team[2].model, null);
  assert.ok(team[2].error);
  assert.equal(team[3].model, 'claude-x');
});

test('keluaran yang formatnya berubah dilaporkan, bukan dikosongkan diam-diam', async () => {
  const team = await listTeam(fake({ 'profile show produser': async () => 'Model: ?' }));
  assert.ok(team[0].error);
});

test('kanban gagal: jumlah tugas null (tidak diketahui), bukan nol', async () => {
  const team = await listTeam(fake({ 'kanban assignees --json': () => Promise.reject(new Error('x')) }));
  assert.equal(team[0].tasks, null);
  assert.equal(team[0].model, 'claude-x');
});

test('argumen tidak lewat shell', async () => {
  const out = await hermes(['$(id); echo'], '/bin/echo');
  assert.equal(out, '$(id); echo\n');
});
