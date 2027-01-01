import React, { useState, useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { BookFilters, BookTable, Pagination } from './BookList';
import ServerLoadingMessage from './ServerLoadingMessage';
import ServerErrorMessage from './ServerErrorMessage';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const PAGE_SIZE = 10;

function Search() {
  const [params, setParams] = useSearchParams();
  // The route key changes even when retrying the same search.
  const { key } = useLocation();
  const query = params.get('search') || '';
  const initialAI = params.get('ai') === '1';
  const selectedLang = params.get('language') || '';
  const selectedCategory = params.get('category') || '';
  const searched = params.has('search') || Boolean(selectedLang || selectedCategory);

  const [keyword, setKeyword] = useState(query);
  const [aiSearch, setAiSearch] = useState(initialAI);
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setKeyword(query);
    setAiSearch(initialAI);
    setError(false);
    setLoading(searched);
    setBooks([]);
    setCurrentPage(1);
    if (!searched) return;

    const smart = query && initialAI;
    const url = new URL(smart ? '/api/books/smart_search/' : '/api/books/', API_URL);
    if (query) url.searchParams.set(smart ? 'q' : 'search', query);
    if (selectedLang) url.searchParams.set('language', selectedLang);
    if (selectedCategory) url.searchParams.set('category', selectedCategory);

    // Render may take over a minute to wake up on the first request.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 75_000);
    let active = true;
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal, credentials: 'omit' });
        if (!response.ok) throw new Error('Search failed');
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('Invalid search results');
        if (active) setBooks(data);
      } catch {
        if (active) setError(true);
      } finally {
        clearTimeout(timeout);
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [key, query, initialAI, selectedLang, selectedCategory, searched]);

  function search(ai, language = selectedLang, category = selectedCategory) {
    const next = { search: keyword };
    if (ai) next.ai = '1';
    if (language) next.language = language;
    if (category) next.category = category;
    setParams(next);
  }

  const handleSearch = (e) => {
    e.preventDefault();
    search(false);
  };

  const handleAISearch = () => {
    setAiSearch(true);
    if (keyword.trim()) search(true);
  };

  return (
    <main className="main-content info-page">
      <br /><br />
      <h1>자료 검색</h1>

      <div className="info-section search-wrapper">
        <form onSubmit={handleSearch} className="library-search-form" role="search">
          <div className="search-row">
            <input
              type="text"
              aria-label="자료 검색"
              placeholder="도서명, 저자, 청구기호 등을 입력하세요"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className="search-input-lg"
            />
            <button type="submit" className="search-btn-lg">검색</button>
            <button
              type="button"
              className={`ai-search-btn${aiSearch ? ' active' : ''}`}
              onClick={handleAISearch}
              aria-pressed={aiSearch}
              title="AI 검색 모드: 의미 기반 하이브리드 검색을 사용합니다 (몇 초 정도 걸릴 수 있어요)"
            >
              ✦ AI 검색
            </button>
          </div>

          <BookFilters
            language={selectedLang}
            category={selectedCategory}
            onChange={(language, category) => search(aiSearch, language, category)}
          />
        </form>
      </div>

      <div className="info-section">
        <h2>검색 결과</h2>
        {loading ? (
          <ServerLoadingMessage />
        ) : error ? (
          <ServerErrorMessage
            message="검색 결과를 불러오는데 실패했습니다."
            germanMessage="Die Suchergebnisse konnten nicht geladen werden."
          />
        ) : (
          <>
            <BookTable
              key={currentPage}
              books={books.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)}
              emptyMessage={searched ? '검색 결과가 없습니다.' : '검색어를 입력해 주세요.'}
            />
            <Pagination
              currentPage={currentPage}
              totalPages={Math.ceil(books.length / PAGE_SIZE)}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </div>
    </main>
  );
}

export default Search;
