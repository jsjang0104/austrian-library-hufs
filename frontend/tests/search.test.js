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

const notice = {
  notice_id: 7, title: '운영 시간 안내', post_date: '2026-03-02T09:00:00Z', view_count: 42,
};

function publicResponse({ pathname }) {
  if (pathname === '/api/notices/') return Response.json([notice]);
  if (pathname === '/api/notices/7/') {
    return Response.json({ ...notice, content: '개관\n<em>09:00</em>' });
  }
  if (pathname === '/api/books/' || pathname === '/api/books/smart_search/') return Response.json([book]);
  return new Response(null, { status: 404 });
}

before(async () => {
  dom = new JSDOM('<div id="root"></div>', { url: 'https://library.example/' });
  for (const key of ['window', 'document', 'localStorage', 'sessionStorage', 'Event', 'FormData', 'HTMLElement', 'HTMLInputElement', 'Node']) {
    globalThis[key] = dom.window[key];
  }
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  ({ act } = await import('react'));
  globalThis.fetch = async (input, options) => {
    const url = new URL(input);
    calls.push({ url, options });
    return transport(url);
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
    loader: { '.css': 'empty', '.png': 'empty', '.jpg': 'empty', '.gif': 'empty' },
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
  transport = publicResponse;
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
    const input = document.querySelector('form input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function submit() {
  await act(async () => document.querySelector('form')
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
}

function isNoindex() {
  const tags = [...document.head.querySelectorAll('meta[name="robots"]')];
  assert.ok(tags.length <= 1);
  return tags.some((tag) => tag.content.includes('noindex'));
}

function assertPublicRead({ url, options }, path) {
  assert.equal(url.origin + url.pathname, `https://api.example${path}`);
  assert.equal(options.method ?? 'GET', 'GET');
  assert.equal(options.credentials, 'omit');
  assert.equal(new Headers(options.headers).has('Authorization'), false);
}

test('home loads only public notices and a search submits only the literal query without credentials', async () => {
  await open('/');
  assert.equal(calls.length, 1);
  assertPublicRead(calls[0], '/api/notices/');
  assert.equal(calls[0].url.search, '');
  assert.equal(isNoindex(), false);
  assert.ok(document.querySelector('a[href="/search"]'));
  await enter('Kafka & Wien #1?');
  await submit();
  assert.equal(window.location.pathname, '/search');
  assert.equal(isNoindex(), true);
  assert.equal(calls.length, 2);
  assertPublicRead(calls[1], '/api/books/');
  assert.deepEqual(Object.fromEntries(calls[1].url.searchParams), { search: 'Kafka & Wien #1?' });
  const row = document.querySelector('.book-row');
  assert.deepEqual([...row.cells].map((cell) => cell.textContent), ['K-1', 'Die Verwandlung', 'Franz Kafka', '독일어', '문학', 'A1-4']);
  await act(async () => row.click());
  assert.match(document.querySelector('.book-detail-cell').textContent, /변신.*프란츠 카프카.*소설/);
  await act(async () => document.querySelector('a[href="/"]').click());
  assert.equal(isNoindex(), false);
  assertPublicRead(calls[2], '/api/notices/');
});

test('header pairs the Korean library name and menu labels with German translations', async () => {
  await open('/');
  const title = document.querySelector('header .site-title');
  assert.equal(title.getAttribute('href'), '/');
  assert.match(title.textContent, /^한국외국어대학교 오스트리아 도서관/);
  assert.equal(title.querySelector('[lang="de"]').textContent, 'Österreichische Bibliothek');
  const links = [...document.querySelectorAll('header .main-nav a')];
  assert.deepEqual(links.map(link => [
    link.getAttribute('href'),
    link.firstChild.textContent.trim(),
    link.querySelector('span[lang="de"]')?.textContent.trim(),
  ]), [
    ['/search', '자료 검색', 'Katalogsuche'],
    ['/catalog', '전체 도서', 'Alle Bücher'],
    ['/board', '공지 사항', 'Mitteilungen'],
    ['/info', '도서관 안내', 'Bibliotheksinfo'],
    ['/about', 'AI 도서관', 'KI-Bibliothek'],
  ]);
});

test('home links to the public notice detail and board, with no account links', async () => {
  await open('/');
  assert.doesNotMatch(document.querySelector('header').textContent, /회원가입|로그인|내 서재/);
  const item = document.querySelector('main a[href="/notice/7"]');
  assert.ok(item.textContent.includes(notice.title));
  await act(async () => item.click());
  assertPublicRead(calls[1], '/api/notices/7/');
  assert.equal(document.querySelector('main h1').textContent, notice.title);
  assert.equal(document.querySelector('.notice-content').textContent, '개관\n<em>09:00</em>');
  assert.equal(document.querySelector('.notice-content em'), null);
  await act(async () => document.querySelector('main a[href="/board"]').click());
  assertPublicRead(calls[2], '/api/notices/');
  assert.equal(document.querySelector('main a[href="/notice/7"]').textContent.trim(), notice.title);
  assert.match(document.querySelector('main').textContent, /조회수: 42/);
  assert.equal(calls.length, 3);
});

test('public library and AI guides display their illustrations without API calls', async () => {
  await open('/info');
  assert.match(document.querySelector('main').textContent, /이용 시간/);
  assert.ok(document.querySelector('main img[alt*="위치"]'));
  await act(async () => document.querySelector('header a[href="/about"]').click());
  assert.match(document.querySelector('main').textContent, /장르 분류 AI.*의미 기반 검색 AI/s);
  assert.ok(document.querySelector('main img[alt="Normalized Confusion Matrix"]'));
  assert.equal(calls.length, 0);
  assert.equal(isNoindex(), false);
});

test('missing notice provides a recovery link and cannot be indexed', async () => {
  await open('/notice/999');
  assertPublicRead(calls[0], '/api/notices/999/');
  assert.equal(isNoindex(), true);
  assert.match(document.querySelector('main').textContent, /찾을 수 없습니다/);
  assert.ok(document.querySelector('main a[href="/board"]'));
});

test('malformed notice IDs are rejected before issuing requests', async () => {
  await open('/notice/7%2Fprivate');
  assert.equal(calls.length, 0);
  assert.equal(isNoindex(), true);
});

test('home search remains usable if public notices fail to load', async () => {
  transport = () => new Response(null, { status: 400 });
  await open('/');
  assert.match(document.querySelector('[role="alert"]').textContent, /공지/);
  transport = publicResponse;
  await enter('Kafka');
  await submit();
  assert.match(document.querySelector('main').textContent, /Die Verwandlung/);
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

function catalogResponse(url) {
  const page = Number(url.searchParams.get('page') || 1);
  const offset = (page - 1) * 20;
  const count = 1201;
  const link = (number) => {
    const target = new URL(url);
    target.searchParams.set('page', number);
    return target.href;
  };
  return Response.json({
    count,
    next: offset + 20 < count ? link(page + 1) : null,
    previous: page > 1 ? link(page - 1) : null,
    results: Array.from({ length: Math.min(20, count - offset) }, (_, i) => ({
      ...book, book_id: offset + i + 1, call_number: `K-${offset + i + 1}`,
    })),
  });
}

test('the catalog menu opens the collection without a query and requests only the current page', async () => {
  await open('/');
  const menu = document.querySelector('header nav a[href="/catalog"]');
  transport = catalogResponse;
  await act(async () => menu.click());
  assert.equal(document.querySelector('main h1').textContent.trim(), '전체 도서 목록');
  assert.equal(isNoindex(), false);
  assert.match(document.querySelector('main').textContent, /1,201\s*권/);
  assert.equal(calls.length, 2);
  assertPublicRead(calls[1], '/api/books/catalog/');
  assert.equal(calls[1].url.searchParams.has('search'), false);
  assert.equal(document.querySelectorAll('.book-row').length, 20);
  await act(async () => document.querySelector('.book-title').click());
  assert.match(document.querySelector('.book-detail-cell').textContent, /변신.*프란츠 카프카.*소설/);
  await act(async () => document.querySelector('[aria-label="다음 페이지"]').click());
  assert.equal(calls.length, 3);
  assertPublicRead(calls[2], '/api/books/catalog/');
  assert.equal(calls[2].url.searchParams.get('page'), '2');
  assert.equal(new URL(window.location.href).searchParams.get('page'), '2');
  assert.equal(document.querySelector('.book-row td').textContent, 'K-21');
  assert.equal(document.querySelector('.book-detail-cell'), null);
});

test('a catalog bookmark loads the final partial page and filter changes restart at page one', async () => {
  transport = catalogResponse;
  await open('/#/catalog?page=61&language=DE&category=Literatur');
  assert.equal(window.location.pathname, '/catalog');
  assert.equal(window.location.hash, '');
  assert.equal(document.querySelectorAll('.book-row').length, 1);
  assert.equal(document.querySelector('.book-row td').textContent, 'K-1201');
  assert.equal(document.querySelector('[aria-label="다음 페이지"]').disabled, true);
  const language = document.querySelector('select[aria-label="언어"]');
  const category = document.querySelector('select[aria-label="분야"]');
  assert.equal(language.value, 'DE');
  assert.equal(category.value, 'Literatur');
  for (const [filter, value] of [[language, 'KR'], [category, 'Geschichte']]) {
    await act(async () => {
      filter.value = value;
      filter.dispatchEvent(new Event('change', { bubbles: true }));
    });
    assertPublicRead(calls.at(-1), '/api/books/catalog/');
    for (const { searchParams } of [calls.at(-1).url, new URL(window.location.href)]) {
      assert.equal(searchParams.get('page') || '1', '1');
      assert.equal(searchParams.get('language'), 'KR');
      assert.equal(searchParams.get('category'), filter === language ? 'Literatur' : 'Geschichte');
    }
  }
  const reset = [...document.querySelectorAll('main button')].find(btn => btn.textContent.includes('초기화'));
  await act(async () => reset.click());
  for (const { searchParams } of [calls.at(-1).url, new URL(window.location.href)]) {
    assert.equal(searchParams.has('category') || searchParams.has('language'), false);
  }
});

test('a stale catalog page can recover and jump by number without losing the filter', async () => {
  transport = () => new Response(null, { status: 404 });
  await open('/catalog?language=DE&page=99');
  const recover = document.querySelector('main [role="alert"] button');
  assert.match(recover.textContent, /첫 페이지/);
  transport = catalogResponse;
  await act(async () => recover.click());
  assert.equal(document.querySelector('.book-row td').textContent, 'K-1');
  const jump = document.querySelector('form.catalog-jump input[name="page"]');
  jump.valueAsNumber = 61;
  await submit();
  assert.deepEqual(Object.fromEntries(calls.at(-1).url.searchParams), { language: 'DE', page: '61' });
  assert.equal(document.querySelector('.book-row td').textContent, 'K-1201');
});

test('catalog distinguishes a failed request from an empty collection and supports retry', async () => {
  transport = () => Promise.reject(new Error('offline'));
  await open('/catalog');
  assert.ok(document.querySelector('main [role="alert"]'));
  const retry = [...document.querySelectorAll('main button')].find(btn => btn.textContent.includes('다시 시도'));
  transport = () => Response.json({ count: 0, results: [], next: null, previous: null });
  await act(async () => retry.click());
  assert.equal(document.querySelector('main [role="alert"]'), null);
  assert.match(document.querySelector('main').textContent, /없습니다/);
  assert.equal(document.querySelector('.book-row'), null);
  assert.equal(document.querySelector('.pagination'), null);
});

for (const path of ['/login', '/register', '/mypage', '/not-found']) {
  test(`${path} shows a recovery link without requests`, async () => {
    await open(path);
    assert.equal(calls.length, 0);
    assert.equal(isNoindex(), true);
    assert.match(document.body.textContent, /페이지를 찾을 수 없습니다/);
    assert.ok(document.querySelector('main a[href="/"]'));
  });
}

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

test('legacy bookmarks support all restored public pages', () => {
  for (const path of ['/board', '/notice/7', '/about', '/info']) {
    window.history.replaceState(null, '', `/#${path}`);
    migrateLegacyHashRoute();
    assert.equal(window.location.pathname, path);
    assert.equal(window.location.hash, '');
  }
});

test('legacy conversion preserves anchors and rejects retired and external destinations', () => {
  for (const path of ['/#hours', '/#/login', '/#/mypage', '/#/register', '/#//attacker.example/search', '/#/\\attacker.example/search']) {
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
