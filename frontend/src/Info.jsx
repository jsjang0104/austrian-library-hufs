import React from 'react';
import locationGif from './assets/location.gif';

function Info() {
  return (
    <main className="main-content info-page">
      <h1>도서관 안내</h1>
      <section className="about-section">
        <h2>도서관 소개</h2>
        <p>한국외국어대학교 서양어대학 독일어과 소속 오스트리아도서관 (Austrian Library, Österreichische Bibliothek)은 1982년 오스트리아 대사관으로부터 직접 독일어 서적 수천 권을 기증받으며 그 역사가 시작되었습니다.
          현재는 총 10,000여 권을 소장한 국내에 몇 안 되는 <strong>독일어권 어문학 전문 도서관</strong>입니다.
          <br />
          국내에서 쉽게 접할 수 없는 독일어 서적을 비치해 학생과 교수진의 독일어권 문학과 어학 연구를 지원합니다.
        </p>
      </section>
      <section className="info-section">
        <h2>이용 시간</h2>
        <p><strong>학기 중</strong> 09:00 ~ 17:00</p>
        <p><strong>방학 중</strong> 10:00 ~ 15:00</p>
        <p><strong>점심시간</strong> 12:00 ~ 13:00</p>
        <p>※ 주말 및 공휴일은 휴관입니다.</p>
      </section>
      <section className="info-section">
        <h2>위치 안내</h2>
        <p>(02450) 서울특별시 동대문구 이문로 107 한국외국어대학교 서울캠퍼스 본관 301호</p>
        <p>Austrian Library, Hankuk University of Foreign Studies, 107, Imun-ro, Dongdaemun-gu, Seoul, 02450, Republic of Korea</p>
        <img src={locationGif} alt="도서관 위치 안내" width="613" height="377" />
      </section>
      <section className="info-section">
        <h2>규정</h2>
        <p><strong>대출 방법</strong></p>
        <p>도서 대출과 반납은 오스트리아 도서관을 직접 방문해 주세요.</p>
        <p>방문 전에 홈페이지에서 도서를 검색하고 청구기호를 확인할 수 있습니다.</p>
        <p>도서 대출 예약은 불가능합니다.</p>
        <br />
        <p><strong>대출 가능 권수 및 기한</strong></p>
        <p>전임교수, 비전임교수 15권 (3개월)</p>
        <p>대학원생 10권 (1개월)</p>
        <p>학부생, 졸업생 5권 (2주)</p>
        <br />
        <p><strong>기증 안내</strong></p>
        <p>
          도서 기증은 독일어과 학과장실(<a href="mailto:deutsch@hufs.ac.kr">deutsch@hufs.ac.kr</a>)로
          기증할 도서의 종류와 권수를 알려 주시면 안내해 드립니다.
        </p>
      </section>
    </main>
  );
}

export default Info;
