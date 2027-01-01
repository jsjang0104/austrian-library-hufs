import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { NoticeMeta } from './BoardPage';
import ServerErrorMessage from './ServerErrorMessage';
import ServerLoadingMessage from './ServerLoadingMessage';
import useNotices from './useNotices';

export default function NoticeDetailPage() {
  const { noticeId } = useParams();
  const { data: notice, loading, error } = useNotices(noticeId);

  return (
    <main className="main-content about-page notice-page">
      {!loading && !notice && <meta name="robots" content="noindex, follow" />}
      <h1>{notice?.title || '공지'}</h1>
      <div className="about-section">
        {loading ? <ServerLoadingMessage /> : error ? (
          <ServerErrorMessage
            message="공지를 불러오는 데 실패했습니다."
            germanMessage="Die Mitteilung konnte nicht geladen werden."
          />
        ) : notice ? (
          <>
            <NoticeMeta notice={notice} />
            <div className="notice-content">{notice.content}</div>
          </>
        ) : (
          <p>해당 공지사항을 찾을 수 없습니다.</p>
        )}
        {!loading && (
          <div className="notice-back">
            <Link to="/board">{notice ? '목록으로' : '목록으로 돌아가기'}</Link>
          </div>
        )}
      </div>
    </main>
  );
}
