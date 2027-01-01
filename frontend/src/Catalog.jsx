import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { BookFilters, BookTable, Pagination } from './BookList';
import ServerLoadingMessage from './ServerLoadingMessage';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const PAGE_SIZE = 20;

function catalogParams(page, language, category) {
  const params = new URLSearchParams();
  if (page > 1) params.set('page', page);
  if (language) params.set('language', language);
  if (category) params.set('category', category);
  return params;
}

function CatalogResults({ page, language, category, onPageChange, onRetry }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const url = new URL('/api/books/catalog/', API_URL);
    url.search = catalogParams(page, language, category).toString();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 75_000);
    let active = true;

    async function load() {
      try {
        const response = await fetch(url, { credentials: 'omit', signal: controller.signal });
        if (response.status === 404 && page > 1) {
          if (active) setError('page');
          return;
        }
        if (!response.ok) throw new Error('Catalog request failed');
        const result = await response.json();
        if (!Number.isSafeInteger(result?.count) || result.count < 0 || !Array.isArray(result.results)) {
          throw new Error('Invalid catalog response');
        }
        if (active) setData(result);
      } catch {
        if (active) setError('request');
      } finally {
        clearTimeout(timeout);
      }
    }
    load();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [page, language, category]);

  if (error) {
    const missing = error === 'page';
    return (
      <div className="catalog-error" role="alert">
        <p>{missing ? '해당 페이지가 없습니다.' : '도서 목록을 불러오지 못했습니다.'}</p>
        <p lang="de">{missing ? 'Diese Seite ist nicht verfügbar.' : 'Die Bücherliste konnte nicht geladen werden.'}</p>
        <button type="button" className="page-btn" onClick={missing ? () => onPageChange(1) : onRetry}>
          {missing ? '첫 페이지로' : '다시 시도'}
        </button>
      </div>
    );
  }
  if (!data) return <ServerLoadingMessage />;

  const { count, results } = data;
  const pages = Math.ceil(count / PAGE_SIZE);
  const offset = (page - 1) * PAGE_SIZE;
  const filtered = language || category;
  return (
    <div className="catalog-results">
      <div className="catalog-summary">
        <p role="status">
          <strong>총 {count.toLocaleString('ko-KR')}권</strong>
          {count > 0 && <span>제목순 · {(offset + 1).toLocaleString('ko-KR')}–{(offset + results.length).toLocaleString('ko-KR')}권</span>}
        </p>
        {pages > 1 && (
          <form className="catalog-jump" onSubmit={event => {
            event.preventDefault();
            onPageChange(event.currentTarget.elements.page.valueAsNumber);
          }}>
            <input type="number" name="page" aria-label="페이지 번호" inputMode="numeric"
              min="1" max={pages} defaultValue={page} required />
            <span>/ {pages}페이지</span>
            <button type="submit" className="page-btn">이동</button>
          </form>
        )}
      </div>
      <BookTable
        books={results}
        emptyMessage={filtered ? '선택한 조건에 맞는 도서가 없습니다.' : '등록된 도서가 없습니다.'}
      />
      <Pagination currentPage={page} totalPages={pages} onPageChange={onPageChange} />
    </div>
  );
}

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const { key } = useLocation();
  const heading = useRef(null);
  const language = params.get('language') || '';
  const category = params.get('category') || '';
  const requested = Number(params.get('page'));
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;

  function changePage(next) {
    if (next === page) return;
    setParams(catalogParams(next, language, category));
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: 'start' });
  }

  return (
    <main className="main-content catalog-page">
      <div className="catalog-toolbar">
        <h1 tabIndex={-1} ref={heading}>전체 도서 목록</h1>
        <div className="catalog-filters">
          <BookFilters language={language} category={category}
            onChange={(lang, subject) => setParams(catalogParams(1, lang, subject))} />
          <button type="button" className="page-btn" disabled={!language && !category}
            onClick={() => setParams({})}>초기화</button>
        </div>
      </div>
      <CatalogResults
        key={key}
        page={page}
        language={language}
        category={category}
        onPageChange={changePage}
        onRetry={() => setParams(catalogParams(page, language, category))}
      />
    </main>
  );
}
