# OBKDS: Outdated Business Knowledge Detection System

> *Detect outdated knowledge. Prevent incorrect business decisions.*

OBKDS is an AI-powered knowledge verification platform. You give it your business documents (policies, FAQs, training material, procedures) and it:

1. **Finds outdated statements.** These are older documents that still say "30 days" when the new policy says "14 days".
2. **Detects conflicts** between documents: different numbers, dates or opposite rules ("allowed" vs "not allowed").
3. **Maps dependencies.** It shows which documents reuse or reference the outdated content, so you can see the impact.
4. **Scores risk** per document and department.
5. **Recommends corrective actions**, assigns them to owners and notifies people.
6. **Answers questions** through an AI Knowledge Assistant that prefers current information and warns about outdated sources.

It has two parts that share one backend:
- a public marketing website: Home, Features, How it works, Solutions, Industries, Security, About, Request a Demo, Login and Register;
- the authenticated application, with 14 modules plus Demo Requests.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript (strict), Vite, Tailwind CSS, React Router, TanStack Query, Recharts, React Flow, Lucide |
| Backend | Python, FastAPI, Pydantic, SQLAlchemy 2, JWT auth (PyJWT + bcrypt) |
| Database | PostgreSQL 16 + pgvector (HNSW index), Alembic migrations |
| AI / NLP | Sentence Transformers (`all-MiniLM-L6-v2` from Hugging Face), cosine similarity, regex fact extraction, numeric/date comparison, rule-based validation |
| Documents | PyMuPDF (PDF), python-docx (DOCX), TXT, BeautifulSoup (web pages) |
| Testing | Pytest (unit + API integration), Vitest + React Testing Library |
| Deployment | Docker, Docker Compose, environment variables, nginx |

## Quick start (Docker, recommended)

```bash
cp .env.example .env          # optional: change passwords / JWT secret
docker compose up --build
```

- App and website: http://localhost:8080
- API docs (Swagger): http://localhost:8000/docs

The first start downloads the AI model and seeds demo data: 11 sample documents with real outdated and conflicting knowledge.

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | admin@obkds.com | Admin@123 |
| Manager | manager@obkds.com | Manager@123 |
| Analyst | analyst@obkds.com | Analyst@123 |
| Viewer | viewer@obkds.com | Viewer@123 |

## Local development (without Docker for the app)

Requirements: Python 3.12+, Node 20+, and PostgreSQL with pgvector. The easiest way to get the database is `docker compose up -d db`.

```bash
# Backend
cd backend
python -m venv .venv
.venv\Scripts\activate                # macOS/Linux: source .venv/bin/activate
pip install torch --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
copy .env.example .env               # macOS/Linux: cp
uvicorn app.main:app --reload        # runs migrations + seeds on startup

# Frontend (new terminal)
cd frontend
npm install
npm run dev                          # http://localhost:5173 (proxies /api to :8000)
```

No internet access for the model? Set `EMBEDDING_MODEL=hashing` to use the built-in offline embedder. Accuracy is lower, but everything still works.

## Tests

```bash
cd backend  && python -m pytest          # 37 tests: NLP rules, assistant, API integration (SQLite, offline)
cd frontend && npm test -- --run         # 38 tests: components, pages, API client
cd frontend && npm run build             # strict type-check + production build
cd backend  && python eval/assistant_eval.py   # AI assistant accuracy on 50 known questions (needs the app running)
```

## Explainer video ("How OBKDS Works", About page)

A ~110 s animated explainer built with [Remotion](https://www.remotion.dev/) (React + TypeScript) in `frontend/src/video/`.

| File | What to edit |
|---|---|
| `src/video/script.ts` | Voice-over lines, caption text and timings, on-screen labels, the site URL |
| `src/video/video.config.ts` | All timing: scene lengths, cross-fade, easing curves, stagger delays, parallax, audio mix |
| `src/video/scenes/*.tsx` | One component per scene (Hook, Problem, Reveal, Solution, HowItWorks, Connections, IntegrationsWall, EndCard) |
| `src/video/theme.ts` | Reads brand colours from `tailwind.config.js` and the slate CSS variables from `index.css` |

```bash
cd frontend
npm run video:studio     # live preview / scrub through the timeline in the browser
npm run video:audio      # (Windows) regenerate voice-over + music from script.ts
npm run video:render     # 1920x1080, 30 fps MP4 with audio -> public/video/obkds-explainer.mp4
# same as: npx remotion render ObkdsExplainer public/video/obkds-explainer.mp4
npx remotion still ObkdsExplainer --frame=1100 --jpeg-quality=96 public/video/obkds-explainer-poster.jpg   # poster image
```

- **On the website:** in development the About page plays the live composition with `@remotion/player`. The production build plays the rendered MP4, and falls back to the live player if the MP4 is missing.
- **Audio:** `npm run video:audio` generates `public/audio/vo.mp3` and `music.mp3` for free and offline. The voice-over uses Windows text-to-speech, with each caption line spoken at its caption time; the music is synthesised. Replace either file with a real recording at any time (same name), then run `npm run video:render`. The music is automatically ducked while the voice-over speaks.
- **Captions:** they are not burned into the MP4. The website's **CC** button turns them on: a WebVTT track built from `script.ts` for the MP4, or `showCaptions` for the live player.
- **Licence:** Remotion is free for individuals and small teams. Larger companies need a Remotion company licence; see remotion.dev/license.

## Project structure

```
OBKDS/
├── docker-compose.yml        # db (pgvector) + backend + frontend
├── backend/
│   ├── app/
│   │   ├── main.py           # FastAPI app, CORS, routers, startup
│   │   ├── config.py         # settings from environment variables
│   │   ├── database.py       # SQLAlchemy engine/session
│   │   ├── models.py         # database tables
│   │   ├── schemas.py        # request/response validation (Pydantic)
│   │   ├── security.py       # bcrypt + JWT
│   │   ├── deps.py           # current user + role checks
│   │   ├── seed.py           # demo data
│   │   ├── routers/          # API endpoints grouped by feature
│   │   └── services/         # business logic + AI pipeline
│   │       ├── extraction.py # PDF/DOCX/TXT/HTML to text
│   │       ├── nlp.py        # sentences, facts, polarity, rules
│   │       ├── embeddings.py # Sentence Transformers + cosine similarity
│   │       ├── analyzer.py   # detection engine (outdated/conflicts/deps)
│   │       ├── risk.py       # risk scoring
│   │       └── search.py     # pgvector semantic search + assistant
│   ├── alembic/              # database migrations
│   ├── sample_data/          # 11 demo business documents
│   └── tests/
├── frontend/                 # React app (see docs/FRONTEND_GUIDE.md)
└── docs/
    ├── VIVA_GUIDE.md         # explanation of every part, in simple language
    ├── FRONTEND_GUIDE.md
    └── API_CONTRACT.md       # every endpoint and data type
```

## Documentation

- **[docs/VIVA_GUIDE.md](docs/VIVA_GUIDE.md):** how everything works, file by file, plus likely viva questions.
- **[docs/FRONTEND_GUIDE.md](docs/FRONTEND_GUIDE.md):** frontend structure, routing, auth and pages.
- **[docs/API_CONTRACT.md](docs/API_CONTRACT.md):** every endpoint and data type.
