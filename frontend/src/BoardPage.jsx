import React from 'react';
import { Link } from 'react-router-dom';
import ServerErrorMessage from './ServerErrorMessage';
import ServerLoadingMessage from './ServerLoadingMessage';
import useNotices from './useNotices';

export function NoticeMeta({ notice }) {
  return (
    <div className="notice-meta">
      <span>작성자: 도서관</span>
      <span>작성일: {new Date(notice.post_date).toLocaleDateString()}</span>
      <span>조회수: {notice.view_count}</span>
    </div>
  );
}

export default function BoardPage() {
  const { data: notices, loading, error } = useNotices();

  return (
    <main className="main-content about-page notice-page">
      <h1>공지</h1>
      <div className="about-section">
        {loading ? <ServerLoadingMessage /> : error ? (
          <ServerErrorMessage
            message="공지를 불러오는 데 실패했습니다."
            germanMessage="Die Mitteilungen konnten nicht geladen werden."
          />
        ) : (
          <ul className="board-notices">
            {notices?.length ? notices.map(notice => (
              <li key={notice.notice_id}>
                <Link to={`/notice/${notice.notice_id}`}>{notice.title}</Link>
                <NoticeMeta notice={notice} />
              </li>
            )) : <li>- 등록된 공지가 없습니다.</li>}
          </ul>
        )}
      </div>
    </main>
  );
}
