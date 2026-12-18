import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBookmark,
  generateSlug,
  loadBookmarks,
  normalizeUrl,
  parseStoredBookmarks,
  STORAGE_KEY,
} from './bookmarks.ts';

test('URL with and without https:// normalises to the same value', () => {
  const a = normalizeUrl('www.example.com');
  const b = normalizeUrl('https://www.example.com');
  const c = normalizeUrl('  https://www.example.com/  ');
  assert.equal(a, 'https://www.example.com');
  assert.equal(a, b);
  assert.equal(a, c);
});

test('invalid URLs are rejected', () => {
  for (const bad of ['', '   ', 'not a url', 'javascript:alert(1)', 'ftp://example.com', 'nodot', null, 42]) {
    assert.equal(normalizeUrl(bad), null, String(bad));
  }
});

test('slugs are mona- plus base62 and unique', () => {
  const slug = generateSlug([], () => 0.5);
  assert.match(slug, /^mona-[0-9A-Za-z]{4}$/);
  const next = generateSlug([slug], () => 0.5);
  assert.notEqual(next, slug);
});

test('loading empty, corrupted, legacy or non-array values recovers', () => {
  const cases: unknown[] = [
    null,
    undefined,
    '',
    '{not json',
    'null',
    '42',
    '"text"',
    '{"url":"https://a.com","slug":"mona-abcd"}',
    '["https://a.com","https://b.com"]',
    '[{"link":"https://a.com","id":"x"}]',
    '[null,1,"x",{"url":5,"slug":"mona-abcd"},{"url":"https://a.com","slug":"bad"}]',
  ];
  for (const raw of cases) assert.deepEqual(parseStoredBookmarks(raw), [], String(raw));

  const throwing = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {},
    removeItem() {},
  };
  assert.deepEqual(loadBookmarks(throwing), []);
  assert.deepEqual(loadBookmarks(null), []);
});

test('valid entries survive and malformed ones are dropped', () => {
  const raw = JSON.stringify([
    { url: 'example.com', slug: 'mona-7fk2' },
    { url: 'https://a.com', slug: 'mona-7fk2' },
    { url: 'nope', slug: 'mona-zzzz' },
  ]);
  assert.deepEqual(parseStoredBookmarks(raw), [{ url: 'https://example.com', slug: 'mona-7fk2' }]);
  const storage = { getItem: (k: string) => (k === STORAGE_KEY ? raw : null), setItem() {}, removeItem() {} };
  assert.equal(loadBookmarks(storage).length, 1);
});

test('bookmark formats as "<url> :: <slug>"', () => {
  assert.equal(
    formatBookmark({ url: 'https://www.example.com', slug: 'mona-7fk2' }),
    'https://www.example.com :: mona-7fk2',
  );
});
