import React, { useState } from 'react';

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

export function BookFilters({ language, category, onChange }) {
  return (
    <div className="filter-group">
      <select
        value={language}
        aria-label="언어"
        onChange={(e) => onChange(e.target.value, category)}
        className="search-input-lg"
      >
        <option value="">-- 언어 전체 --</option>
        <option value="DE">독일어</option>
        <option value="KR">한국어</option>
        <option value="EN">영어</option>
        <option value="ETC">기타</option>
      </select>

      <select
        value={category}
        aria-label="분야"
        onChange={(e) => onChange(language, e.target.value)}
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
  );
}

export function BookTable({ books, emptyMessage }) {
  const [expandedBookId, setExpandedBookId] = useState(null);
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
            books.map((book) => {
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
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ currentPage, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;

  const pages = [1];
  const start = Math.max(2, currentPage - 2);
  const end = Math.min(totalPages - 1, currentPage + 2);
  if (start > 2) pages.push('...');
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < totalPages - 1) pages.push('...');
  pages.push(totalPages);

  return (
    <nav className="pagination" aria-label="페이지 이동">
      <button
        type="button"
        className="page-btn"
        onClick={() => onPageChange(currentPage - 1)}
        aria-label="이전 페이지"
        disabled={currentPage === 1}
      >
        &lt;
      </button>
      {pages.map((page, index) =>
        page === '...' ? (
          <span key={'ellipsis-' + index} className="page-ellipsis" aria-hidden="true">...</span>
        ) : (
          <button
            type="button"
            key={page}
            aria-current={currentPage === page ? 'page' : undefined}
            className={currentPage === page ? 'page-btn active' : 'page-btn'}
            onClick={() => onPageChange(page)}
          >
            {page}
          </button>
        )
      )}
      <button
        type="button"
        className="page-btn"
        onClick={() => onPageChange(currentPage + 1)}
        aria-label="다음 페이지"
        disabled={currentPage === totalPages}
      >
        &gt;
      </button>
    </nav>
  );
}
