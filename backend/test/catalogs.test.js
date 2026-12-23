import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.CATALOGS_TABLE_NAME = 'catalogs-test';
const { dynamodb } = await import('../src/utils/dynamodb.js');
const { handler } = await import('../src/index.js');

let store;
beforeEach(() => {
  store = new Map();
  dynamodb.scan = async () => [...store.values()];
  dynamodb.get = async (_t, { id }) => store.get(id);
  dynamodb.put = async (_t, item) => { store.set(item.id, item); return item; };
  dynamodb.update = async (_t, { id }, updates) => {
    store.set(id, { ...store.get(id), ...updates });
    return store.get(id);
  };
  dynamodb.delete = async (_t, { id }) => { store.delete(id); };
});

const call = (httpMethod, id, body) => handler({
  httpMethod,
  path: id ? `/catalogs/${id}` : '/catalogs',
  pathParameters: id ? { id } : null,
  body: body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body),
});
const parse = (res) => JSON.parse(res.body);
const entry = { imageUrl: 'https://example.com/a.jpg', title: '봄', details: '2025', description: '설명' };

test('creates a catalog and keeps entry order', async () => {
  const second = { imageUrl: 'https://example.com/b.jpg' };
  const res = await call('POST', null, { title: '도록', entries: [entry, second] });
  assert.equal(res.statusCode, 201);
  const catalog = parse(res);
  assert.deepEqual(catalog.entries, [entry, { ...second, title: '', details: '', description: '' }]);
  assert.deepEqual(parse(await call('GET', catalog.id)), catalog);
  assert.equal(parse(await call('GET')).length, 1);
});

test('drops unknown fields', async () => {
  const catalog = parse(await call('POST', null, { title: '도록', hacked: 1, entries: [{ ...entry, x: 1 }] }));
  assert.equal(catalog.hacked, undefined);
  assert.equal(catalog.entries[0].x, undefined);
});

test('rejects invalid input', async () => {
  for (const body of [
    '{bad json', 'null', {}, { title: '  ' }, { title: 1 },
    { title: 'a', entries: 'x' }, { title: 'a', entries: [null] },
    { title: 'a', entries: [{ title: 'no image' }] },
    { title: 'a', entries: [{ imageUrl: 'javascript:alert(1)' }] },
    { title: 'a', coverUrl: 'javascript:alert(1)' },
    { title: 'a', backCoverUrl: 'javascript:alert(1)' },
  ]) {
    assert.equal((await call('POST', null, body)).statusCode, 400, JSON.stringify(body));
  }
  assert.equal(store.size, 0);
});

test('stores front and back covers separately', async () => {
  const front = 'https://example.com/front.jpg';
  const back = 'https://example.com/back.jpg';
  const { id } = parse(await call('POST', null, { title: '도록', coverUrl: front, backCoverUrl: back }));
  const saved = parse(await call('GET', id));
  assert.equal(saved.coverUrl, front);
  assert.equal(saved.backCoverUrl, back);
  const updated = parse(await call('PUT', id, { backCoverUrl: '' }));
  assert.equal(updated.coverUrl, front);
  assert.equal(updated.backCoverUrl, '');
});

test('updates and deletes', async () => {
  const { id } = parse(await call('POST', null, { title: '도록', description: '글', entries: [entry] }));
  const updated = parse(await call('PUT', id, { title: '새 도록', entries: [] }));
  assert.equal(updated.title, '새 도록');
  assert.equal(updated.description, '글');
  assert.deepEqual(updated.entries, []);
  assert.equal((await call('PUT', id, { title: '' })).statusCode, 400);
  assert.equal((await call('DELETE', id)).statusCode, 204);
  assert.equal((await call('GET', id)).statusCode, 404);
  assert.equal((await call('PUT', id, { title: 'a' })).statusCode, 404);
});
