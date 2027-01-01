import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

let dom;
let act;
let mount;
let root;
let calls;
let transport;
let migrateLegacyHashRoute;
let clearLegacyStorage;

const book = {
  book_id: 1, call_number: 'K-1', title: 'Die Verwandlung', author: 'Franz Kafka',
  language: 'DE', category: 'Literatur', location: 'A1-4',
  translated_title: '변신', translated_author: '프란츠 카프카', search_text: '소설',
};

before(async () => {
  dom = new JSDOM('<div id="root"></div>', { url: 'https://library.example/' });
  for (const key of ['window', 'document', 'localStorage', 'sessionStorage', 'Event', 'FormData', 'HTMLElement', 'HTMLInputElement', 'Node']) {
    globalThis[key] = dom.window[key];
  }
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  ({ act } = await import('react'));
  globalThis.fetch = async (url, options) => {
    calls.push({ url: new URL(url), options });
    return transport();
  };
  const { outputFiles } = await build({
    stdin: {
      contents: `
        import React from 'react';
        import { createRoot } from 'react-dom/client';
        import { BrowserRouter } from 'react-router-dom';
        import App from './src/App.jsx';
        export { migrateLegacyHashRoute, clearLegacyStorage } from './src/legacyRoutes.js';
        export function mount(node) {
          const root = createRoot(node);
          root.render(<BrowserRouter><App /></BrowserRouter>);
          return root;
        }
      `,
      loader: 'jsx', resolveDir: process.cwd(),
    },
    bundle: true, write: false, format: 'esm', packages: 'external',
    loader: { '.css': 'empty', '.png': 'empty', '.jpg': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'https://api.example' }) },
  });
  const code = outputFiles[0].text.replace(/from "([^".][^"]*)"/g,
    (_, name) => `from ${JSON.stringify(import.meta.resolve(name))}`);
  ({ mount, migrateLegacyHashRoute, clearLegacyStorage } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`));
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  transport = () => Response.json([book]);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
});
after(() => dom.window.close());

async function open(path) {
  window.history.replaceState(null, '', path);
  clearLegacyStorage();
  migrateLegacyHashRoute();
  await act(async () => { root = mount(document.querySelector('#root')); });
}

async function enter(value) {
  await act(async () => {
    const input = document.querySelector('main input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function submit() {
  await act(async () => document.querySelector('main form')
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
}

function isNoindex() {
  const tags = [...document.head.querySelectorAll('meta[name="robots"]')];
  assert.ok(tags.length <= 1);
  return tags.some((tag) => tag.content.includes('noindex'));
}

test('home makes no requests and a search submits only the literal query without credentials', async () => {
  await open('/');
  assert.equal(calls.length, 0);
  assert.equal(isNoindex(), false);
  assert.ok(document.querySelector('a[href="/search"]'));
  await enter('Kafka & Wien #1?');
  await submit();
  assert.equal(window.location.pathname, '/search');
  assert.equal(isNoindex(), true);
  assert.equal(calls.length, 1);
  const { url, options } = calls[0];
  assert.equal(url.origin + url.pathname, 'https://api.example/api/books/');
  assert.deepEqual(Object.fromEntries(url.searchParams), { search: 'Kafka & Wien #1?' });
  assert.equal(options.method ?? 'GET', 'GET');
  assert.equal(options.credentials, 'omit');
  assert.equal(new Headers(options.headers).has('Authorization'), false);
  const row = document.querySelector('.book-row');
  assert.deepEqual([...row.cells].map((cell) => cell.textContent), ['K-1', 'Die Verwandlung', 'Franz Kafka', '독일어', '문학', 'A1-4']);
  await act(async () => row.click());
  assert.match(document.querySelector('.book-detail-cell').textContent, /변신.*프란츠 카프카.*소설/);
  await act(async () => document.querySelector('a[href="/"]').click());
  assert.equal(isNoindex(), false);
});

test('legacy smart search bookmarks, filters and a switch to keyword search work', async () => {
  await open('/#/search?search=Kafka%20Wien&ai=1');
  assert.equal(window.location.pathname, '/search');
  assert.equal(window.location.hash, '');
  assert.equal(calls.length, 1);
  const filters = document.querySelectorAll('select');
  assert.equal(filters.length, 2);
  for (const [index, value] of ['DE', 'Literatur'].entries()) {
    await act(async () => {
      filters[index].value = value;
      filters[index].dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  assert.equal(calls.length, 3);
  assert.equal(calls.at(-1).url.pathname, '/api/books/smart_search/');
  assert.deepEqual(Object.fromEntries(calls.at(-1).url.searchParams), {
    q: 'Kafka Wien', language: 'DE', category: 'Literatur',
  });
  await submit();
  assert.equal(calls.at(-1).url.pathname, '/api/books/');
  assert.deepEqual(Object.fromEntries(calls.at(-1).url.searchParams), {
    search: 'Kafka Wien', language: 'DE', category: 'Literatur',
  });
});

test('blank keyword browses all books and pagination works', async () => {
  await open('/search');
  assert.equal(calls.length, 0);
  transport = () => Response.json(Array.from({ length: 11 }, (_, i) => ({ ...book, book_id: i+1 })));
  await submit();
  assert.equal(calls[0].url.href, 'https://api.example/api/books/');
  assert.equal(document.querySelectorAll('.book-row').length, 10);
  await act(async () => document.querySelector('.pagination button:last-of-type').click());
  assert.equal(document.querySelectorAll('.book-row').length, 1);
});

test('retired and unknown pages show a recovery link without requests', async () => {
  await open('/mypage');
  assert.equal(calls.length, 0);
  assert.equal(isNoindex(), true);
  assert.match(document.body.textContent, /페이지를 찾을 수 없습니다/);
  assert.ok(document.querySelector('main a[href="/"]'));
});

test('legacy storage cleanup removes only app credentials and profile keys', () => {
  const keys = ['accessToken', 'refreshToken', 'userName', 'userSid', 'userRole', 'userEmail'];
  for (const store of [localStorage, sessionStorage]) {
    for (const key of keys) store.setItem(key, 'old');
    store.setItem('unrelated', 'keep');
  }
  clearLegacyStorage();
  for (const store of [localStorage, sessionStorage]) {
    assert.equal(store.length, 1);
    assert.equal(store.getItem('unrelated'), 'keep');
  }
});

test('legacy conversion preserves anchors and rejects external destinations', () => {
  for (const path of ['/#hours', '/#//attacker.example/search', '/#/\\attacker.example/search']) {
    window.history.replaceState(null, '', path);
    const before = window.location.href;
    migrateLegacyHashRoute();
    assert.equal(window.location.href, before);
  }
});

test('a new query cancels the previous request', async () => {
  transport = () => new Promise(() => {});
  await open('/search?search=Kafka');
  assert.ok(document.querySelector('main [role="status"]'));
  await enter('Wien');
  transport = () => Response.json([]);
  await submit();
  assert.equal(calls[0].options.signal.aborted, true);
  assert.match(document.body.textContent, /검색 결과가 없습니다/);
});

for (const path of ['/search?search=Kafka', '/search?search=Kafka&ai=1']) {
  for (const status of [null, 503]) {
    test(`${path} shows bilingual guidance after ${status ?? 'network error'} and supports retry`, async () => {
      transport = () => status ? new Response(null, { status }) : Promise.reject(new Error('offline'));
      await open(path);
      const error = document.querySelector('main [role="alert"]');
      assert.match(error.querySelector('p:last-child [lang="ko"]').textContent, /ctrl\+shift\+R/);
      assert.match(error.querySelector('p:last-child [lang="de"]').textContent, /Strg\+Umschalt\+R/);
      assert.doesNotMatch(document.querySelector('main').textContent, /검색 결과가 없습니다/);
      transport = () => Response.json([book]);
      await submit();
      assert.equal(document.querySelector('main [role="alert"]'), null);
      assert.match(document.querySelector('main').textContent, /Die Verwandlung/);
    });
  }
}
