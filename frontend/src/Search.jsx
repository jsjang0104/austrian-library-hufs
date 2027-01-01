import React, { useState, useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import './App.css';
import ServerLoadingMessage from './ServerLoadingMessage';
import ServerErrorMessage from './ServerErrorMessage';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
const PAGE_SIZE = 10;
const LANG_MAP = {
  KR: '한국어', Korean: '한국어',
  DE: '독일어', Deutsch: '독일어',
  EN: '영어', English: '영어',
  ETC: '기타',
};
const CATEGORY_MAP = {
  Literatur: '문학',
  Sprachwissenschaft: '어학',
  Geschichte: '역사',
  Sozialwissenschaften: '사회과학',
  Sonstiges: '기타',
};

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
  const [expandedBookId, setExpandedBookId] = useState(null);

  useEffect(() => {
    setKeyword(query);
    setAiSearch(initialAI);
    setError(false);
    setLoading(searched);
    setBooks([]);
    setCurrentPage(1);
    setExpandedBookId(null);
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

  const goToPage = (page) => {
    setExpandedBookId(null);
    setCurrentPage(page);
  };

  const toggleRow = (bookId) => {
    setExpandedBookId((prev) => (prev === bookId ? null : bookId));
  };

  const renderBookDetail = (book) => {
    const hasTranslation = Boolean(book.translated_title || book.translated_author);
    const hasSearchText = Boolean(book.search_text);

    if (!hasTranslation && !hasSearchText) {
      return <p className="book-detail-empty">등록된 추가 정보가 없습니다.</p>;
    }

    const translationParts = [
      book.translated_title && `제목 번역: ${book.translated_title}`,
      book.translated_author && `저자 번역: ${book.translated_author}`
    ].filter(Boolean);

    return (
      <>
        <span className="book-detail-caption">✦ AI 생성 정보입니다</span>
        {translationParts.length > 0 && (
          <p className="book-detail-translation">{translationParts.join(' · ')}</p>
        )}
        {hasSearchText && <p className="book-detail-text">{book.search_text}</p>}
      </>
    );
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

          <div className="filter-group">
            <select
              value={selectedLang}
              aria-label="언어"
              onChange={(e) => search(aiSearch, e.target.value)}
              className="search-input-lg"
            >
              <option value="">-- 언어 전체 --</option>
              <option value="DE">독일어</option>
              <option value="KR">한국어</option>
              <option value="EN">영어</option>
              <option value="ETC">기타</option>
            </select>

            <select
              value={selectedCategory}
              aria-label="분야"
              onChange={(e) => search(aiSearch, selectedLang, e.target.value)}
              className="search-input-lg"
            >
              <option value="">-- 분야 전체 --</option>
              <option value="Literatur">문학</option>
              <option value="Sprachwissenschaft">어학</option>
              <option value="Geschichte">역사</option>
              <option value="Sozialwissenschaften">사회과학</option>
              <option value="Sonstiges">기타</option>
            </select>
          </div>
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
            <div className="table-container">
              <table className="library-table">
                <thead>
                  <tr>
                    <th width="15%">청구기호</th>
                    <th width="30%">제목</th>
                    <th width="15%">저자</th>
                    <th width="10%">언어</th>
                    <th width="10%">분야</th>
                    <th width="10%">위치</th>
                  </tr>
                </thead>
                <tbody>
                  {books.length > 0 ? (
                    books.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE).map((book) => {
                      const bookId = book.id || book.book_id;
                      const isExpanded = expandedBookId === bookId;
                      return (
                        <React.Fragment key={bookId}>
                          <tr
                            className="book-row"
                            onClick={() => toggleRow(bookId)}
                            aria-expanded={isExpanded}
                          >
                            <td>{book.call_number}</td>
                            <td className="text-left">
                              <button type="button" className="book-title" aria-expanded={isExpanded}>
                                {book.title}
                              </button>
                            </td>
                            <td>{book.author || '-'}</td>
                            <td>{LANG_MAP[book.language] || book.language}</td>
                            <td>{CATEGORY_MAP[book.category] || book.category}</td>
                            <td>{book.location || '-'}</td>
                          </tr>
                          {isExpanded && (
                            <tr className="book-detail-row">
                              <td colSpan="6" className="book-detail-cell">
                                {renderBookDetail(book)}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="6" className="no-result">
                        {searched ? "검색 결과가 없습니다." : "검색어를 입력해 주세요."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {books.length > PAGE_SIZE && (() => {
              const totalPages = Math.ceil(books.length / PAGE_SIZE);
              const delta = 2;
              const pages = [];
              const range = [];
              for (let i = Math.max(2, currentPage - delta); i <= Math.min(totalPages - 1, currentPage + delta); i++) {
                range.push(i);
              }
              pages.push(1);
              if (range[0] > 2) pages.push('...');
              pages.push(...range);
              if (range[range.length - 1] < totalPages - 1) pages.push('...');
              if (totalPages > 1) pages.push(totalPages);

              return (
                <div className="pagination">
                  <button
                    className="page-btn"
                    onClick={() => goToPage(currentPage - 1)}
                    aria-label="이전 페이지"
                    disabled={currentPage === 1}
                  >
                    &lt;
                  </button>
                  {pages.map((page, idx) =>
                    page === '...' ? (
                      <span key={`ellipsis-${idx}`} className="page-ellipsis">...</span>
                    ) : (
                      <button
                        key={page}
                        aria-current={currentPage === page ? 'page' : undefined}
                        className={`page-btn ${currentPage === page ? 'active' : ''}`}
                        onClick={() => goToPage(page)}
                      >
                        {page}
                      </button>
                    )
                  )}
                  <button
                    className="page-btn"
                    onClick={() => goToPage(currentPage + 1)}
                    aria-label="다음 페이지"
                    disabled={currentPage === totalPages}
                  >
                    &gt;
                  </button>
                </div>
              );
            })()}
          </>
        )}
      </div>
    </main>
  );
}

export default Search;
