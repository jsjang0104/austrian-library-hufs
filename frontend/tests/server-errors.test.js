import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';

let dom;
let act;
let mount;
let root;
let transport;
let requests;

before(async () => {
  dom = new JSDOM('<div id="root"></div>', { url: 'https://library.example/' });
  for (const key of ['window', 'document', 'localStorage', 'sessionStorage', 'Event', 'FormData', 'HTMLElement', 'HTMLInputElement', 'Node']) {
    globalThis[key] = dom.window[key];
  }
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  ({ act } = await import('react'));
  globalThis.fetch = async (url, options) => {
    requests.push({ url: new URL(url), options });
    return transport(options);
  };
  const { outputFiles } = await build({
    stdin: {
      contents: `
        import React from 'react';
        import { createRoot } from 'react-dom/client';
        import { BrowserRouter } from 'react-router-dom';
        import App from './src/App.jsx';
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
  ({ mount } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`));
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  requests = [];
  transport = () => Promise.reject(new Error('Offline'));
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
});
after(() => dom.window.close());

async function open(path) {
  window.history.replaceState(null, '', path);
  await act(async () => { root = mount(document.querySelector('#root')); });
}

function assertRefreshGuidance() {
  const error = document.querySelector('main [role="alert"], #notice-list [role="alert"]');
  assert.ok(error, 'API failures must show an error rather than an empty result');
  const korean = [...error.querySelectorAll('[lang="ko"]')].map((node) => node.textContent).join(' ');
  const german = [...error.querySelectorAll('[lang="de"]')].map((node) => node.textContent).join(' ');
  assert.match(korean, /ctrl\+shift\+R/);
  assert.match(korean, /command\+shift\+R/);
  assert.match(german, /Strg\+Umschalt\+R/);
  assert.match(german, /Command\+Umschalt\+R/);
}

const notice = { notice_id: 7, title: '방학 중 운영 안내', post_date: '2026-12-24', view_count: 1, content: '운영 시간' };

for (const path of ['/', '/board', '/notice/7']) {
  test(`${path} loads notices without a reload when the server takes over a minute to wake up`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    transport = ({ signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      setTimeout(() => resolve(Response.json(path === '/notice/7' ? notice : [notice])), 70_000);
    });
    await open(path);
    await act(async () => t.mock.timers.tick(30_000));
    assert.ok(document.querySelector('main [role="status"]'), 'still loading after 30 seconds');
    await act(async () => t.mock.timers.tick(40_000));
    assert.equal(requests.length, 1, 'a slow response should not cause a duplicate request');
    assert.equal(requests[0].options.credentials, 'omit');
    assert.equal(requests[0].url.pathname, path === '/notice/7' ? '/api/notices/7/' : '/api/notices/');
    assert.match(document.querySelector('main').textContent, /방학 중 운영 안내/);
    assert.equal(document.querySelector('main [role="alert"]'), null);
  });
}

test('a notice retry shares the original wait limit when the server stays unavailable', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  transport = () => new Promise((_, reject) => {
    setTimeout(() => reject(new Error('Network error')), 20_000);
  });
  await open('/');
  await act(async () => t.mock.timers.tick(20_000));
  assert.ok(document.querySelector('main [role="status"]'));
  transport = ({ signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  await act(async () => t.mock.timers.tick(2_000));
  assert.equal(requests.length, 2);
  await act(async () => t.mock.timers.tick(52_999));
  assert.ok(document.querySelector('main [role="status"]'));
  await act(async () => t.mock.timers.tick(1));
  assert.equal(requests[1].options.signal.aborted, true);
  assertRefreshGuidance();
});

for (const [path, status] of [['/'], ['/board', 503]]) {
  test(`${path} recovers from an initial ${status ?? 'network failure'} without refreshing`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    if (status) transport = () => new Response(null, { status });
    await open(path);
    assert.ok(document.querySelector('main [role="status"]'));
    transport = () => Response.json([notice]);
    await act(async () => t.mock.timers.tick(2_000));
    assert.equal(requests.length, 2);
    assert.match(document.querySelector('main').textContent, /방학 중 운영 안내/);
    assert.equal(document.querySelector('main [role="alert"]'), null);
  });
}

test('leaving the home page cancels the pending notice retry', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await open('/');
  assert.ok(document.querySelector('main [role="status"]'));
  await act(async () => document.querySelector('a[href="/info"]').click());
  await act(async () => t.mock.timers.tick(5_000));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.signal.aborted, true);
});

for (const path of ['/', '/board', '/notice/7']) {
  for (const status of [null, 403, 503]) {
    test(`${path} shows bilingual refresh guidance when the API is ${status ?? 'offline'}`, async (t) => {
      t.mock.timers.enable({ apis: ['setTimeout'] });
      if (status) transport = () => new Response(null, { status });
      await open(path);
      await act(async () => t.mock.timers.tick(5_000));
      assertRefreshGuidance();
      assert.doesNotMatch(document.querySelector('main').textContent, /등록된 공지가 없습니다|해당 공지사항을 찾을 수 없습니다/);
      // Only transient list failures can be retried. Detail requests count views.
      assert.equal(requests.length, path === '/notice/7' || status === 403 ? 1 : 2);
    });
  }
}
