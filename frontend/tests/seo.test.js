import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

let dom;
let act;
let mount;
let migrateLegacyHashRoute;
let root;
let noticeStatus;

before(async () => {
  dom = new JSDOM('<div id="root"></div>', { url: 'https://library.example/' });
  for (const key of ['window', 'document', 'localStorage', 'sessionStorage', 'Event', 'HTMLElement', 'Node']) {
    globalThis[key] = dom.window[key];
  }
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  ({ act } = await import('react'));
  globalThis.fetch = async (input) => {
    if (/\/api\/notices\/\d+\/$/.test(new URL(input).pathname)) {
      if (noticeStatus !== 200) return new Response(null, { status: noticeStatus });
      return Response.json({ notice_id: 7, title: '도서관 운영 안내', content: '공개 공지 내용', post_date: '2026-09-30', view_count: 1 });
    }
    return Response.json([]);
  };
  const { outputFiles } = await build({
    stdin: {
      contents: `
        import React from 'react';
        import { createRoot } from 'react-dom/client';
        import { BrowserRouter } from 'react-router-dom';
        import App from './src/App.jsx';
        export { migrateLegacyHashRoute } from './src/legacyRoutes.js';
        export function mount(node) {
          const root = createRoot(node);
          root.render(<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>);
          return root;
        }
      `,
      loader: 'jsx', resolveDir: process.cwd(),
    },
    bundle: true, write: false, format: 'esm', packages: 'external',
    loader: { '.css': 'empty', '.png': 'empty', '.jpg': 'empty', '.gif': 'empty' },
    define: { 'import.meta.env': JSON.stringify({ VITE_API_URL: 'https://api.example' }) },
  });
  const code = outputFiles[0].text.replace(/from "([^".][^"]*)"/g, (_, name) => `from ${JSON.stringify(import.meta.resolve(name))}`);
  ({ mount, migrateLegacyHashRoute } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`));
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  noticeStatus = 200;
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
});
after(() => dom.window.close());

async function open(path) {
  window.history.replaceState(null, '', path);
  migrateLegacyHashRoute();
  await act(async () => { root = mount(document.querySelector('#root')); });
}

function isNoindex() {
  const tags = [...document.head.querySelectorAll('meta[name="robots"]')];
  assert.ok(tags.length <= 1, 'navigation must not leave duplicate robots metadata');
  return tags.some((tag) => tag.content.includes('noindex'));
}

for (const path of ['/', '/info', '/about', '/board', '/notice/7']) {
  test(`public page ${path} remains indexable and uses ordinary links`, async () => {
    await open(path);
    assert.equal(isNoindex(), false);
    assert.equal(document.querySelector('nav.main-nav a').getAttribute('href'), '/search');
    if (path === '/notice/7') assert.match(document.body.textContent, /공개 공지 내용/);
  });
}

for (const path of ['/search', '/search?search=Kafka&ai=1']) {
  test(`${path} is excluded without leaving noindex on a public page after navigation`, async () => {
    await open(path);
    assert.equal(isNoindex(), true);
    await act(async () => document.querySelector('a[href="/info"]').click());
    assert.equal(window.location.pathname, '/info');
    assert.equal(isNoindex(), false);
    await act(async () => document.querySelector('a[href="/search"]').click());
    assert.equal(isNoindex(), true);
  });
}

for (const status of [404, 503]) {
  test(`a notice with HTTP ${status} is excluded until the next public page`, async () => {
    noticeStatus = status;
    await open('/notice/999');
    assert.equal(isNoindex(), true);
    await act(async () => document.querySelector('a[href="/board"]').click());
    assert.equal(isNoindex(), false);
  });
}

test('normalized legacy paths cannot be reinterpreted as a different origin', () => {
  for (const path of ['/#/.//attacker.example/login', '/#/foo/..//attacker.example/login', '/#/%2e//attacker.example/login']) {
    window.history.replaceState(null, '', path);
    assert.doesNotThrow(() => migrateLegacyHashRoute());
    assert.equal(window.location.origin, 'https://library.example');
    assert.equal(window.location.pathname, '/');
    assert.equal(window.location.hash, path.slice(1));
  }
});
