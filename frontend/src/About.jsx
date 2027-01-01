import React from 'react';
import myImage from './assets/confusion_matrix.png';

function About() {
  return (
    <main className="main-content about-page">
      <h1>AI 도서관</h1>
      <p>
        오스트리아 도서관은 2025년 2학기에 도서 목록을 디지털화했습니다.
        이제 도서관 밖에서도 홈페이지를 통해 소장 도서를 검색할 수 있습니다.<br />
        독일어과에서는 독일어 문헌을 활용한 디지털 인문학 연구의 일환으로
        도서 장르를 분류하고 검색을 돕는 AI 기술을 도입했습니다.
      </p>

      <section className="tech-AI-1">
        <h2>1. 장르 분류 AI (Genre Classification)</h2>
        <h3>1.1 도입 배경</h3>
        <p>
          도서 목록을 구축할 때 한 권씩 분야를 판단하고 입력하는 데 드는 시간과 오류를 줄이기 위해
          도서 제목과 저자로 분야를 예측하는 AI 모델을 학습시켰습니다.
        </p>
        <h3>1.2 모델 학습</h3>
        <p>
          베를린 국립도서관이 공개한 <a href="https://huggingface.co/datasets/SBB/ARK-Metadata">다국어 도서 데이터셋</a>을
          학습용 80%, 검증용 10%, 테스트용 10%로 나누었습니다.
          이 데이터로 <a href="https://huggingface.co/google-bert/bert-base-multilingual-cased">mBERT</a>를
          문학, 어학, 사회과학, 역사 네 분야를 분류하도록 추가 학습했습니다.<br />
          <a href="https://huggingface.co/jsjang0104/book-genre-classifier-bert">학습한 장르 분류 모델 보기</a>
        </p>
        <h3>1.3 모델 성능</h3>
        <p><strong>Overall Metrics</strong></p>
        <p>Accuracy(Overall) 0.7291</p>
        <p>F1-Score(Weighted) 0.7284</p>
        <p>F1-Score(Macro) 0.7262</p>
        <p>Precision(Weighted) 0.7314</p>
        <p>Recall(Weighted) 0.7291</p>
        <br />

        <p><strong>클래스별 F1-Score</strong></p>
        <p>역사 (Geschichte) 0.6868</p>
        <p>문학 (Literatur) 0.7348</p>
        <p>사회과학 (Sozialwissenschaften) 0.7800</p>
        <p>어학 (Sprachwissenschaft) 0.7032</p>
        <br />

        <p><strong>Normalized Confusion Matrix</strong></p>
        <img src={myImage} alt="도서 분야별 실제 분류와 예측 분류를 비교한 정규화 혼동 행렬" width="778" height="680" />
        <h3>1.4 서비스 배포</h3>
        <p>
          <a href="https://huggingface.co/spaces/jsjang0104/Book-Classifier">도서 장르 분류 서비스</a>는
          도서 분야를 예측한 뒤 저자와 위치 등의 정보를 조합해 청구기호를 생성합니다.
          사서는 예측한 분야와 청구기호를 검토한 뒤 도서 목록에 반영합니다.
          수백 권의 도서도 한 번에 처리할 수 있습니다.
        </p>
      </section>

      <section className="tech-AI-2">
        <h2>2. 의미 기반 검색 AI (Semantic Search)</h2>
        <h3>2.1 도입 배경</h3>
        <p>
          한국어로 ‘괴테’를 입력해 Goethe의 독일어 원서를 찾거나 ‘사랑 소설’, ‘초급 문법’처럼
          주제로 책을 찾을 수 있도록 키워드 검색과 다국어 의미 검색을 결합했습니다.
          검색 페이지에서 <strong>✦ AI 검색</strong>을 켜면 두 방식을 함께 사용합니다.
        </p>
        <h3>2.2 시스템 설계</h3>
        <p>
          <strong>임베딩 입력 텍스트 구성</strong><br />
          도서 제목과 저자 외에도 <a href="https://huggingface.co/Qwen/Qwen3.6-27B-FP8">Qwen</a>이 생성한
          독일어 맥락 요약문과 한국어 번역을 함께 사용합니다.
          생성한 텍스트는 JSON 형식으로 정리하고 다른 언어가 섞였는지 자동으로 검사합니다.
          도서 상세 정보에서도 요약문과 제목·저자 번역을 확인할 수 있습니다.
        </p>
        <br />
        <p>
          <strong>임베딩 사전 계산 (오프라인)</strong><br />
          초기 구축 시 도서 4,328권의 텍스트를 로컬 GPU에서
          <a href="https://huggingface.co/intfloat/multilingual-e5-large"> multilingual-e5-large</a> 모델로
          벡터로 변환하고 FAISS 검색 색인을 만들었습니다.
        </p>
        <br />
        <p>
          <strong>하이브리드 검색 (온라인, 실시간)</strong><br />
          1. 제목과 저자, 번역 제목과 저자명, 청구기호 등에서 검색어가 포함된 도서를 찾습니다.<br />
          2. Hugging Face Inference API로 검색어를 벡터로 변환한 뒤 FAISS 색인에서 의미가 유사한 도서를 찾습니다.<br />
          3. 키워드 검색 결과를 먼저 표시하고 의미 검색 결과에서 중복을 제외해 추가합니다.
        </p>
        <h3>2.3 평가 결과</h3>
        <p>
          검색어 29개에 대해 관련 도서 중 상위 30개 결과에 포함된 비율(Recall@30)을 측정했습니다.<br />
          <strong>평균 Recall@30</strong><br />
          키워드 검색 0.023 / 개편 후 하이브리드 검색(Qwen3.6 + e5-large) 0.339<br />
          맥락 요약문을 개선하고 임베딩 모델을 교체한 뒤 하이브리드 검색의 평균 재현율이 약 11배 높아졌습니다.
        </p>
        <br />
        <p>
          관용 번역 제목을 반영해 ‘마의 산’으로 <i>Der Zauberberg</i>를 찾을 수 있습니다.
          제목이나 저자에 검색어가 없는 경우에도 ‘베를린 장벽’으로 <i>Ein Loch in der Mauer</i>를,
          ‘모험 소설’로 쥘 베른의 <i>Meister Antifers wunderbare Abenteuer</i>를,
          ‘독일어 인명 사전’으로 <i>Lexikon literarischer Gestalten</i>을 찾을 수 있었습니다.
        </p>
      </section>
    </main>
  );
}

export default About;
