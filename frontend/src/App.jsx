import React, { useState } from 'react';
import { Routes, Route, Link, useNavigate } from 'react-router-dom';
import simbol from './assets/simbol.png';
import mainBanner from './assets/main_banner.jpg';
import Search from './Search';
import About from './About';
import Info from './Info';
import BoardPage from './BoardPage';
import NoticeDetailPage from './NoticeDetailPage';
import useNotices from './useNotices';
import ServerErrorMessage from './ServerErrorMessage';
import ServerLoadingMessage from './ServerLoadingMessage';
import './App.css';

function HomeNotices() {
  const { data: notices, loading, error } = useNotices();
  return (
    <section className="main-content content-sections">
      <article className="notice-section" aria-labelledby="notice-heading">
        <h2 id="notice-heading"><Link to="/board">공지 사항</Link></h2>
        <ul id="notice-list" className="info-list">
          {loading ? <li><ServerLoadingMessage /></li> : error ? (
            <li><ServerErrorMessage
              message="공지를 불러오는 데 실패했습니다."
              germanMessage="Die Mitteilungen konnten nicht geladen werden."
            /></li>
          ) : notices?.length ? notices.map(notice => (
            <li key={notice.notice_id}>
              <Link to={'/notice/' + notice.notice_id} title={notice.title}>- {notice.title}</Link>
              <time dateTime={notice.post_date}>{new Date(notice.post_date).toLocaleDateString()}</time>
            </li>
          )) : <li>- 등록된 공지가 없습니다.</li>}
        </ul>
      </article>
    </section>
  );
}

function HomePage() {
  const [keyword, setKeyword] = useState('');
  const navigate = useNavigate();

  function search(ai) {
    const query = keyword.trim();
    if (ai && !query) {
      document.getElementById('search-input').focus();
      return;
    }
    const params = new URLSearchParams({ search: query });
    if (ai) params.set('ai', '1');
    navigate(`/search?${params}`);
  }

  return (
    <main className="home-page">
      <div className="hero-section">
        <img src={mainBanner} alt="" className="main-banner-image" />
        <section className="search-section" aria-label="자료 검색">
          <form className="search-container" role="search" onSubmit={(event) => {
            event.preventDefault();
            search(false);
          }}>
            <label htmlFor="search-input" className="visually-hidden">자료 검색</label>
            <input
              type="search"
              id="search-input"
              className="rectangle-3"
              placeholder="자료 검색"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
            <button className="rectangle-4" type="submit">검색</button>
            <button className="rectangle-ai" type="button" onClick={() => search(true)}
              aria-label="AI 검색">
              ✦ AI 검색
            </button>
          </form>
        </section>
      </div>
      <HomeNotices />
    </main>
  );
}

export default function App() {
  return (
    <div className="desktop">
      <header className="header">
        <div className="header-top">
          <nav className="utility-nav" aria-label="관련 사이트">
            <a href="https://deutsch.hufs.ac.kr/sites/deutsch/index.do">독일어과 home</a>
            <a href="https://www.hufs.ac.kr/sites/hufs/index.do">HUFS home</a>
          </nav>
        </div>
        <div className="header-main">
          <Link to="/" className="site-title">
            <img src={simbol} alt="" className="logo-image" />
            <p className="austrian-library">
              Austrian Library<br />Österreichische Bibliothek<br />한국외국어대학교 <strong>오스트리아 도서관</strong>
            </p>
          </Link>
          <nav className="main-nav" aria-label="메뉴">
            <Link to="/search">자료 검색</Link>
            <Link to="/board">공지 사항</Link>
            <Link to="/info">도서관 안내</Link>
            <Link to="/about">AI 도서관</Link>
          </nav>
        </div>
      </header>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<Search />} />
        <Route path="/board" element={<BoardPage />} />
        <Route path="/notice/:noticeId" element={<NoticeDetailPage />} />
        <Route path="/info" element={<Info />} />
        <Route path="/about" element={<About />} />
        <Route path="*" element={
          <main className="main-content">
            <meta name="robots" content="noindex, follow" />
            <h1>페이지를 찾을 수 없습니다.</h1>
            <Link to="/">홈으로 돌아가기</Link>
          </main>
        } />
      </Routes>
      <footer className="footer">
        <div className="footer-content">
          <address>
            <strong>Adresse | 주소</strong><br />
            02450 서울특별시 동대문구 이문로 107 한국외국어대학교 서울캠퍼스 본관 301호<br />
            서양어대학 독일어과 오스트리아도서관<br />
            Österreichische Bibliothek, Institut für Germanistik<br />
            Hankuk University of Foreign Studies, Hauptgebäude Raum 301, Imun-ro 107, Dongdaemun-gu, 02450 Seoul<br /><br />
            <strong>Tel.</strong> 02-2173-2283<br />
            <strong>E-Mail.</strong> deutsch@hufs.ac.kr
          </address>
          <div>
            <strong>Öffnungszeiten | 운영 시간</strong><br />
            학기 중 (Vorlesungszeit) 09:00~17:00<br />
            방학 중 (Semesterferien) 10:00~15:00<br />
            점심시간 (Mittagspause) 12:00~13:00
          </div>
        </div>
      </footer>
    </div>
  );
}
