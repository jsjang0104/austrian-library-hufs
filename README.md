# Austrian Library HUFS

[Search the HUFS Austrian Library catalog](https://austrian-library-hufs.vercel.app/)

The React site and Django API provide public book search and [library notices](https://austrian-library-hufs.vercel.app/board). The [visitor guide](https://austrian-library-hufs.vercel.app/info) covers opening hours, directions and borrowing in person. The [AI guide](https://austrian-library-hufs.vercel.app/about) explains genre classification and semantic search.

Search by title, author, call number or shelf location, then filter by language and subject. Smart search also checks translated fields and ranks related books with FAISS. Select a title to see its translation and description.

- A digitalization and AI integration project for the Austrian Library affiliated with the [Department of German](https://deutsch.hufs.ac.kr/deutsch/index.do), [Hankuk University of Foreign Studies (HUFS)](https://www.hufs.ac.kr/hufs/index.do).

![HUFS Department of German](docs/images-readme/german-department.png)

- Conducted and managed by Jisoo Jang (HUFS, Department of German · Division of Language and AI) while serving as the library's student manager (*Gongno Scholarship Student*). (2025-2 - present)

- Tied to the following coursework and on-campus competitions:
  - 2025-2 HUFS H-UP Career Exploration Credit Program: full stack development (Excellence Award, team project with J.M.Park and S.C.Yang, supervised by Prof. Joonhyung Park)
  - 2025-2 Understanding Machine Learning: [book genre classifier](https://huggingface.co/spaces/jsjang0104/Book-Classifier) — [GitHub](https://github.com/jsjang0104/Works/tree/main/project/2025-2_book_classifier) (individual project, supervised by Prof. Seungtaek Choi)
  - 2026-1 Information Retrieval and Recommender System: (individual project, supervised by Prof. Seungtaek Choi)

## Local development

From the repository root, use a virtual environment and run the following commands. An empty `DATABASE_URL` selects the local SQLite catalog even when `backend/.env` defines another database.

```sh
python -m pip install -r requirements.txt
export DATABASE_URL="" DEBUG=True
export SECRET_KEY="$(python -c 'import secrets; print(secrets.token_urlsafe(64))')"
python backend/manage.py migrate
python backend/manage.py runserver
```

In another terminal, start the frontend.

```sh
cd frontend
npm ci
VITE_API_URL=http://127.0.0.1:8000 npm run dev:frontend
```

A new database starts with an empty catalog. For deployment, set `DATABASE_URL` to the PostgreSQL catalog, set a strong `SECRET_KEY`, and keep `DEBUG=False`. Set `HF_API_TOKEN` for vector search. Smart search uses keyword and translated matches if inference fails.

## API

| GET endpoint | Use |
| --- | --- |
| `/api/books/?search=Kafka&language=DE&category=Literatur` | Browse or filter the catalog |
| `/api/books/<book_id>/` | Read a book's details |
| `/api/books/smart_search/?q=카프카` | Search original and translated fields with semantic ranking |
| `/api/notices/` | List public notices, newest first |
| `/api/notices/<notice_id>/` | Read a notice and increment its aggregate view count |
| `/health/` | Check uptime without accessing the database |

## Data boundaries

The public API exposes selected fields from `BOOK` and `NOTICE`. It omits staff identifiers and replaces the student credits in the opening announcement with team names. The notice table is reused if it already exists. The site does not support accounts, login or circulation records. Deploying the app does not erase existing database records.

Keep private archives under the repository's ignored `.private/` directory, outside Vite and Django static files. Git ignore rules do not encrypt files or remove prior commits.

## Tests

```sh
(cd backend && python manage.py test --settings=config.test_settings)
(cd frontend && npm test && npm run lint && npm run build)
```
