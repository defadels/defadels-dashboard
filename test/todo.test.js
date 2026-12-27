import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTodo } from '../lib/todo.js';

const item = (title, over = {}) => ({
  id: `d/${title}`, title, missing: [],
  stages: { fact: 'lolos', production: false, ...over.stages },
  files: { assets: over.assets ?? [], references: [], results: [] },
  ...(over.missing && { missing: over.missing }),
});
const slot = (title, iso, over = {}) => ({ contentId: `d/${title}`, iso, status: 'siap-rekam', ...over });
const build = (content, entries, tasks = [], today = '2026-12-27') => buildTodo(content, { entries }, tasks, today);

test('LOLOS tanpa rekaman: minta rekam, tenggat dari tabel atau H-2, urut yang paling mepet', () => {
  const list = build(
    [item('b'), item('a', { missing: ['rekaman .m4a', 'logo'] })],
    [slot('b', '2027-01-04'), slot('a', '2026-12-29', { recordBy: '2026-12-26' })],
  );
  assert.deepEqual(list.map((t) => [t.title, t.kind, t.due, t.days]), [['a', 'rekam', '2026-12-26', -1], ['b', 'rekam', '2027-01-02', 6]]);
  assert.match(list[0].detail, /logo/);
});

test('sesudah rekaman: lengkapi aset, lalu jalankan produser, lalu upload', () => {
  const rec = ['r.m4a'];
  const list = build(
    [
      item('kurang', { assets: rec, missing: ['logo'] }),
      item('siap', { assets: rec }),
      item('jadi', { stages: { production: true } }),
    ],
    [slot('kurang', '2026-12-30'), slot('siap', '2026-12-31'), slot('jadi', '2027-01-01', { status: 'produksi' })],
  );
  assert.deepEqual(list.map((t) => [t.title, t.kind]), [['kurang', 'lengkapi'], ['siap', 'produksi'], ['jadi', 'upload']]);
});

test('tidak ada tugas untuk yang tayang, dilewati, belum lolos, atau sedang dikerjakan tim', () => {
  const list = build(
    [item('tayang'), item('lewat'), item('belum', { stages: { fact: null } }), item('jalan', { assets: ['r.m4a'] })],
    [slot('tayang', '2026-12-28', { status: 'tayang' }), slot('lewat', '2026-12-28', { status: 'dilewati' }), slot('belum', '2026-12-29'), slot('jalan', '2026-12-30')],
    [{ id: 't_1', status: 'running', workspace_path: '/x/Konten/d/jalan' }],
  );
  assert.deepEqual(list, []);
});

test('LOLOS tanpa slot dan verdict tak terbaca tetap muncul; konten lama yang sudah jadi tidak', () => {
  const list = build(
    [item('tanpa-slot'), item('rusak', { stages: { fact: 'unknown' } }), item('lama', { stages: { production: true } })],
    [slot('rusak', '2026-12-30')],
  );
  assert.deepEqual(list.map((t) => [t.title, t.kind]), [['rusak', 'periksa'], ['tanpa-slot', 'rekam']]);
});

test('slot dilewati pada folder yang sama tidak menghapus tugas', () => {
  const list = build([item('dua')], [slot('dua', '2027-01-06'), slot('dua', '2027-01-06', { status: 'dilewati' })]);
  assert.equal(list.length, 1);
});

test('rekaman ada tapi belum .m4a disebut begitu, bukan disuruh merekam ulang', () => {
  const [t] = build([item('a', { assets: ['x.mp3'] })], [slot('a', '2027-01-06')]);
  assert.match(t.detail, /belum \.m4a/);
});

test('kartu produser terblokir pada konten siap produksi hanya jadi satu tugas', () => {
  const list = build([item('a', { assets: ['r.m4a'] })], [slot('a', '2027-01-06')],
    [{ id: 't_1', status: 'blocked', assignee: 'produser', title: 'P', workspace_path: '/k/d/a' }]);
  assert.deepEqual(list.map((t) => t.kind), ['produksi']);
});

test('kartu terblokir jadi keputusan, kecuali kontennya sudah tayang', () => {
  const tasks = [
    { id: 't_1', status: 'blocked', title: 'Cek x', workspace_path: '/k/d/x' },
    { id: 't_2', status: 'blocked', title: 'Lama', workspace_path: '/k/d/y' },
  ];
  const list = build([item('x', { stages: { fact: null } }), item('y')], [slot('x', '2027-01-05'), slot('y', '2026-12-26', { status: 'tayang' })], tasks);
  assert.deepEqual(list.map((t) => [t.kind, t.taskId, t.due]), [['keputusan', 't_1', '2027-01-02']]);
});
