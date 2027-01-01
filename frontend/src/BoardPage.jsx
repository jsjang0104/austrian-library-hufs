//======================================================================
//======================================================================
// 공지사항
//======================================================================
//======================================================================
import React from 'react';
import useNotices from './useNotices';
import { Link } from 'react-router-dom';
import ServerLoadingMessage from './ServerLoadingMessage';
import ServerErrorMessage from './ServerErrorMessage';

function BoardPage() {
  const { data: notices, loading, error } = useNotices();

  if (loading) {
    return (
      <main className="main-content about-page">
        <br /><br /><h1>공지</h1>
        <div className="about-section">
          <ServerLoadingMessage />
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="main-content about-page">
        <br /><br /><h1>공지</h1>
        <div className="about-section">
          <ServerErrorMessage
            message="공지를 불러오는데 실패했습니다."
            germanMessage="Die Mitteilungen konnten nicht geladen werden."
          />
        </div>
      </main>
    );
  }

  return (
    <main className="main-content about-page">
      <br /><br />
      <h1>공지</h1>

      <div className="about-section">
        <ul className="board-notices">

          {notices?.length > 0 ? (
            notices.map(notice => (

              <li
                key={notice.notice_id}
              >

                <div>
                  <Link
                    to={`/notice/${notice.notice_id}`}
                  >
                    {notice.title}
                  </Link>
                </div>
                <div className="notice-meta">
                  <span>
                    작성자: 도서관
                  </span>

                  <span>
                    작성일: {new Date(notice.post_date).toLocaleDateString()}
                  </span>

                  <span>
                    조회수: {notice.view_count}
                  </span>
                </div>

              </li>
            ))
          ) : (
            <li>- 등록된 공지가 없습니다.</li>
          )}
        </ul>
      </div>
    </main>
  );
}

export default BoardPage;
