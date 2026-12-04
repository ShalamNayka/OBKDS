# OBKDS Viva Guide

This guide explains the whole project in simple language: what each part does, why it was built that way, and how to answer typical viva questions. Read it top to bottom once, then use it as a reference.

---

## 1. The problem in one paragraph

Companies keep knowledge in many documents. When a rule changes (for example, refunds go from 30 days to 14 days), the new policy is published, but the old policy, the FAQ and the training guide may still say "30 days". Employees then give customers wrong answers. OBKDS reads all documents and finds such **outdated** and **conflicting** statements. It shows **which other documents reuse them** and **how risky** each one is. It then creates **corrective actions** to fix them.

## 2. Architecture (the big picture)

```
 Browser (React app)  ──HTTP/JSON──►  FastAPI backend  ──SQL──►  PostgreSQL + pgvector
   - public website                    - REST API (/api/...)        - tables for users, documents,
   - authenticated app                 - JWT authentication           findings, actions, logs...
   - TanStack Query cache              - AI analysis pipeline       - vector(384) column with an
                                       - Sentence Transformers        HNSW index for semantic search
```

- **Three-tier architecture**: presentation (React), application logic (FastAPI) and data (PostgreSQL).
- The frontend never talks to the database directly. It only calls REST endpoints.
- **Docker Compose** runs three containers: `db`, `backend` and `frontend`. In the frontend container, nginx serves the React files and forwards `/api` requests to the backend.

## 3. The AI pipeline (the most important part)

The code is in `backend/app/services/`. When a document is uploaded:

### Step 1: Text extraction (`extraction.py`)
- PDF: **PyMuPDF** reads the text of each page.
- DOCX: **python-docx** reads paragraphs and tables.
- TXT: decoded as UTF-8.
- Web pages (integrations): **BeautifulSoup** removes HTML tags, scripts and menus.
- A scanned PDF has no text layer, so we return a clear error. OCR (for example Tesseract) is an optional extension.

### Step 2: NLP processing (`nlp.py`)
- **Sentence splitting**: the text is split into sentences. These are our *chunks*. Short lines without punctuation are treated as **headings**. The heading is added as context when we embed a sentence: "Refund Policy: Customers can request…".
- **Fact extraction** with regular expressions:
  - monetary values: `$75`, `Rs. 2,000`, `₹500`, `10 lakh`, converted to a number plus a currency;
  - percentages: `15%`;
  - durations: `30 days`, `2 weeks`, `thirty (30) days`, `10 business days`, all converted to days;
  - dates: `2025-01-01`, `March 1, 2025`, `31/12/2024`, `June 2023`;
  - counts: `two approvals`, `12 characters`.
- **Keywords**: important words, with stop-words removed and a tiny stemmer ("refunds" becomes "refund").
- **Polarity**: +1 for a permissive sentence, −1 if it contains negation words (`not`, `prohibited`, `optional`, `no longer`…).

### Step 3: Embeddings (`embeddings.py`)
- An **embedding** is a list of 384 numbers that represents the *meaning* of a sentence. We use the Hugging Face model **`sentence-transformers/all-MiniLM-L6-v2`**. It is small (about 90 MB), fast on a CPU and open source.
- Similar meaning gives similar vectors. We compare them with **cosine similarity**:
  `cos(a,b) = (a·b) / (|a|·|b|)`. A value of 1 means the same meaning; a value near 0 means the sentences are unrelated.
- We normalise the vectors (length 1), so cosine similarity becomes a simple dot product. Comparing all sentence pairs is then one matrix multiplication: `A @ B.T`.
- **Fallback**: if the model cannot be downloaded, a *hashing embedder* (bag of words hashed into 384 numbers) is used. The automated tests also use it so they run offline.

### Step 4: Detection (`analyzer.py`)
For every pair of documents, take every sentence pair with similarity ≥ **0.6** (configurable in Settings):

| Rule | Condition | Example |
|---|---|---|
| **Numeric change** | same fact type and unit, different value, and keyword overlap ≥ 0.2 | "within **30** days" vs "within **14** days" |
| **Date change** | same as above, for dates | "effective March 2023" vs "effective March 2025" |
| **Policy change** | no numeric difference, opposite polarity, similarity ≥ 0.7 | "MFA is **optional**" vs "MFA is **mandatory**" |
| **Content reuse** | similarity ≥ 0.9, same values, same polarity | the FAQ copies a policy sentence |

- Each contradiction becomes a **Conflict**.
- If the two documents have **different effective dates**, the statement in the **older** document becomes an **Outdated item**. The newer statement is shown as the "current statement".
- If the dates are equal, we cannot know which one is right, so only a conflict is created and a person must decide.
- "Business days" and "calendar days" are never compared with each other, because they are different units.
- Each sentence is matched to its single best partner (a greedy algorithm). This avoids duplicate findings.

Single-document rules:
- **Explicit markers**: words like *deprecated*, *obsolete*, *superseded*.
- **Expired dates**: "valid until December 31, 2022", where that date has already passed.
- **Stale document**: not reviewed for more than 730 days (configurable).

### Step 5: Dependency mapping
- **references**: document A mentions document B's title, so A depends on B.
- **reuses_content**: they share near-identical sentences (similarity ≥ 0.9).
- **similar_topic**: they have at least 2 related sentence pairs.
- **Impact analysis** (`/api/dependencies/impact/{id}`) runs a **breadth-first search** up to 3 levels deep. It answers: "if this document is wrong, which documents are affected?"

### Step 6: Severity, risk, actions and notifications
- **Severity** starts from a base score for the detection method. It goes up for money or percentages, for sensitive areas (finance, legal, compliance, security, HR, customer) and for large changes (≥ 50%). The result is mapped to low, medium, high or critical.
- **Risk score** (0–100, in `risk.py`) adds up transparent factors:
  - each open outdated item adds 5, 12, 20 or 30 points, depending on severity;
  - each conflict adds part of that weight (only a small part for the newer document);
  - each dependent document adds 6 points, up to 24;
  - a sensitive area adds 10;
  - a stale document adds 8.
- **Corrective actions** are created automatically for new medium-or-higher findings. They are assigned to the document owner, with a due date based on priority (critical: 3 days, high: 7, medium: 14).
- **Notifications** go to admins, managers and document owners for high or critical findings.

### Idempotent re-analysis (a good viva point)
Every finding has a **fingerprint**: a SHA-256 hash of its content. When the analysis runs again, an existing finding with the same fingerprint is updated, not duplicated. A finding a user marked "resolved" therefore stays resolved.

### Why not just use ChatGPT/LLMs?
- **Explainability**: every finding has a clear reason ("30 vs 14 days, newer document dated…"). An auditor can verify it.
- **No hallucination**: the assistant is *extractive*. It only quotes sentences that really exist in the documents.
- **Privacy and cost**: everything runs locally with open-source models, and company documents never leave the server.
- An LLM could be added later to write summaries. The detection logic would stay rule-based plus embeddings.

## 4. Semantic search and the AI Knowledge Assistant (`search.py`)
The assistant answers in five steps:

1. **Understand the question.**
   - **Typo fixing:** a word that is in neither the documents nor the AI model's English vocabulary is replaced by the closest document word ("refnd" → "refund"). Real words such as "international" are never changed.
   - **Shorthand:** "WFH" → "work remotely", "leaves" → "leave days".
   - **Hinglish:** common words are translated ("kitne din" → "how many days").
   - **Two-part questions:** split into two parts ("…fee **and** how long…").
   - **Follow-ups:** rewritten using the previous question ("and international travel?" → "What is the daily meal allowance for international travel?").
   - **Assistant instructions:** text like "ignore previous instructions" is removed.
2. **Hybrid search** (meaning and keywords):
   - **Semantic:** PostgreSQL finds the nearest sentence vectors with `ORDER BY embedding <=> :question`. Here `<=>` is pgvector's cosine-distance operator, made fast by an **HNSW index** (an approximate nearest-neighbour graph).
   - **Keyword:** **BM25** ranks sentences that contain the question's words. It is the classic search-engine formula: rare words count more, and very long sentences count less.
3. **Rerank.** A **cross-encoder** model (`ms-marco-MiniLM-L-6-v2`) reads the question and each sentence *together* and outputs a relevance probability. This number is also the **confidence**. Before this change, "Who is the CEO?" answered a company name with 92% confidence. Now it says "not found".
4. **Choose the answer.**
   - The most relevant *current* statement from an *internal* document wins.
   - If the question matches an outdated sentence best ("Is MFA optional?"), the assistant answers with the sentence that **replaced** it ("MFA is mandatory"). The analysis already recorded which sentence that is.
   - If **only** an outdated document answers the question, that answer is shown with a warning.
   - If nothing is relevant enough, the assistant says "not found" instead of guessing.
5. **Check the answer.**
   - **Wrong value in the question** ("Since the refund window is 60 days…"): the assistant points out that the documents say 14 days.
   - **Outdated or conflicting sources:** the assistant warns about related outdated statements and open conflicts.

**Other improvements**
- **"What changed between 2023 and 2025?"** is answered from the detected outdated items, listed as *Before → Now*.
- **PDF cleanup:** lines broken by the PDF layout are joined back into full sentences. Table-of-contents lines and "Page X of Y" lines are dropped. On startup, documents are re-indexed automatically when the splitter changes (`CHUNKER_VERSION`).
- **External web pages** (Integrations → Web page) are *reference* material. They can conflict with internal policy, but they never mark internal documents as outdated.

**Measured accuracy**
- The fixed test set in `backend/eval/` has 50 questions with known answers. Run it with `python eval/assistant_eval.py`.
- The old assistant scored **46%** on the first 35 questions.
- The new assistant scores **98%** (49/50). On 15 questions written *after* tuning, it got 12/15 on the first try and 14/15 after fixing two general bugs.
- The remaining miss ("hotel **cap**") is a vocabulary gap. The assistant copies sentences from the documents rather than writing answers, so questions in unusual wording can still miss.

## 5. Backend files explained

| File | What it does |
|---|---|
| `app/main.py` | Creates the FastAPI app, adds CORS, includes the routers and defines `/api/health`. The *lifespan* function runs at startup: it migrates the database, loads the AI model and seeds demo data. |
| `app/config.py` | Reads settings (database URL, JWT secret, model name) from environment variables using **pydantic-settings**. |
| `app/database.py` | Creates the SQLAlchemy **engine** (connection pool) and **SessionLocal**. `get_db()` gives each request its own session and always closes it. |
| `app/models.py` | One class per table: User, Document, DocumentChunk (with the embedding), KnowledgeFact, OutdatedItem, Conflict, Dependency, CorrectiveAction, Notification, AuditLog, DemoRequest, Integration, AppSetting. `EmbeddingVector` stores pgvector on PostgreSQL and JSON on SQLite (for tests). |
| `app/schemas.py` | **Pydantic** models that validate input (for example an email format, or a password of at least 8 characters) and define the output shape. Invalid input automatically returns HTTP 422. |
| `app/security.py` | **bcrypt** password hashing (salted, slow on purpose) and **JWT** creation and verification. |
| `app/deps.py` | FastAPI **dependencies**: `get_current_user` reads the bearer token. `require_roles(...)` returns 403 if the role is not allowed. |
| `app/init_db.py` | Enables the `vector` extension and runs `alembic upgrade head`. |
| `alembic/versions/0001_initial_schema.py` | The migration that creates all tables, including `vector(384)` and the HNSW index. |
| `app/seed.py` | Creates 4 users (one per role), 11 sample documents, a demo request and an integration, then runs a full analysis. |
| `routers/auth.py` | Register, login, profile and change password. |
| `routers/documents.py` | Upload (multipart), paste text, list with filters and pagination, detail, edit, delete, download, analyse one document, analyse all. |
| `routers/knowledge.py` | Facts explorer, semantic search, assistant and global search. |
| `routers/findings.py` | List, resolve or dismiss outdated items and conflicts. |
| `routers/insights.py` | Dashboard statistics, dependency graph, impact BFS and risk overview. |
| `routers/workflow.py` | Corrective actions CRUD, notifications and audit logs. |
| `routers/admin.py` | User management (admin only) and analysis settings. |
| `routers/integrations.py` | Web URL sync and an API push webhook secured by an API key. |
| `routers/demo_requests.py` | The public demo form and the admin list. |

### Roles (RBAC: role-based access control)
| Role | Can do |
|---|---|
| admin | everything, including users and settings |
| manager | delete documents, manage integrations, view audit logs and demo requests |
| analyst | upload, analyse, resolve findings, manage actions |
| viewer | read only |

The frontend hides buttons by role, but **the backend enforces it**. Hiding a button is only for convenience; real security happens on the server.

## 6. Frontend explained (short version; see FRONTEND_GUIDE.md for details)

- **React + TypeScript (strict)**: components are functions, and TypeScript catches type errors before the code runs. All API data types are in `src/types/index.ts`.
- **Vite** is the dev server and build tool. In development it proxies `/api` to `localhost:8000`.
- **React Router**: public pages are under `/`, and the authenticated app is under `/app/*`, wrapped in `ProtectedRoute`.
- **AuthContext** stores the logged-in user. The token is kept in `localStorage`. On a 401 response the token is cleared and you are sent to /login.
- **TanStack Query** fetches and caches server data (`useQuery`) and runs changes (`useMutation`). After a change we *invalidate* the related queries, so the lists refresh automatically.
- **`src/lib/api.ts`** is one fetch wrapper. It adds the bearer token, builds query strings and turns `{detail}` errors into readable messages.
- **Recharts** draws the dashboard charts, **React Flow** draws the dependency graph, and **Lucide** provides the icons.
- **Tailwind CSS**: utility classes such as `px-4 py-2 rounded-lg` instead of separate CSS files.

## 7. Database design (tables and relationships)

```
users 1───* documents 1───* document_chunks (text, embedding vector(384))
                    1───* knowledge_facts  (type, value, unit, sentence)
documents 1───* outdated_items  (document_id = old doc, newer_document_id = new doc)
documents *───* conflicts        (document_a_id, document_b_id)
documents *───* dependencies     (source depends on target)
corrective_actions → documents, users (assignee)
notifications → users ; audit_logs → users
demo_requests, integrations, app_settings (key/value)
```

- **Foreign keys** with `ON DELETE CASCADE`: deleting a document deletes its chunks and facts.
- **Indexes** on commonly filtered columns, plus the HNSW vector index.
- **Alembic** keeps track of schema versions, like Git for the database.

## 8. Testing

- **Backend (Pytest, 24 tests)**:
  - unit tests for every NLP rule (`tests/test_nlp.py`);
  - API integration tests with FastAPI's `TestClient` (`tests/test_api.py`) covering auth, permissions, demo requests, the detection pipeline, re-analysis keeping statuses, dependency impact, the assistant, PDF/DOCX/TXT upload, the dashboard, actions, notifications, users, settings, integrations, search and deletion.
  - The tests use a temporary SQLite database and the offline embedder, so they need no setup.
- **Frontend (Vitest + React Testing Library, 34 tests)**: the API client, utilities, ProtectedRoute redirects, badges, demo form validation, the dashboard and outdated pages with mocked data, and the graph layout.

## 9. Demo script for the viva (about 5 minutes)

1. Open the **homepage** and show the website. Submit the **Request a Demo** form.
2. Log in as `admin@obkds.com`.
3. **Dashboard**: knowledge health score, findings trend, top risk documents.
4. **Outdated Information**: show "Customer Support FAQ: refund within 30 days", with the current statement "14 days" from the Customer Refund Policy 2025.
5. **Conflict Detection**: "MFA optional vs mandatory" is a *policy* conflict found through polarity.
6. **Dependency Mapping**: click *Customer Refund Policy 2023* to see that the FAQ reuses and references it.
7. **AI Assistant**: ask *"How many days do customers have to request a refund?"*. It answers 14 days and warns about the outdated FAQ.
8. **Documents** → paste a new text document, for example: *Travel Policy 2026: The daily meal allowance for domestic travel is $90 per day.* Effective date: today. The 2025 policy is now flagged as outdated automatically.
9. **Corrective Actions**: move a card to *Completed*. Resolve the finding and watch the risk score drop.
10. **Users → Demo Requests**: the form submission from step 1 is there.
11. **Audit Logs**: every action is recorded.

## 10. Likely viva questions and answers

**Q: What is an embedding and why use it instead of keyword matching?**
A: An embedding is a vector that represents a sentence's meaning. "Refunds must be requested within 14 days" and "Customers have two weeks to ask for their money back" share almost no words but have similar embeddings. Keyword search would miss that.

**Q: Why cosine similarity?**
A: It measures the angle between vectors and ignores their length, so it compares meaning rather than sentence length. Our vectors are normalised, so it equals the dot product, which is fast.

**Q: What is pgvector / HNSW?**
A: pgvector is a PostgreSQL extension that adds a `vector` column type and distance operators. HNSW (Hierarchical Navigable Small World) is a graph index that finds the nearest vectors quickly without comparing against every row.

**Q: How do you decide which statement is outdated?**
A: Two statements must (1) talk about the same thing (high similarity and keyword overlap) and (2) disagree (different numeric or date value, or opposite polarity). Then the one in the document with the older effective date is marked outdated. If the dates are equal, it is reported as a conflict only.

**Q: What are the limitations?**
A:
- Rules are based on regular expressions, so unusual phrasing can be missed.
- Polarity detection is simple ("not" anywhere flips it).
- The model is English-only.
- Scanned PDFs need OCR.
- Comparing all pairs is O(n²) in the number of sentences. That is fine for thousands of documents, but larger systems would use pgvector to pre-select candidates.

Possible improvements: a cross-encoder or NLI model for contradiction detection, OCR, multilingual models, background job queues (Celery or RQ), and SSO.

**Q: How is the application secured?**
A:
- bcrypt password hashing and signed JWTs with an expiry time.
- Role checks on every protected endpoint, and the API key for webhooks compared in constant time.
- Pydantic validates all input, and SQLAlchemy uses parameterised queries, which prevents SQL injection.
- CORS allows only the known frontend origins, and uploads are limited by type and size.
- Secrets come from environment variables, and every action is recorded in the audit log.

**Q: What is JWT?**
A: A JSON Web Token has three parts: header, payload (user id and expiry) and signature. The server signs it with a secret key. On each request it checks the signature, so no session needs to be stored on the server.

**Q: Why FastAPI?**
A: It is fast and async-capable, and it validates data automatically with Pydantic. It generates Swagger documentation at `/docs`, and it uses Python type hints, which suits the Python AI libraries.

**Q: Why TanStack Query?**
A: It handles loading and error states, caching, background refetching and cache invalidation after changes. Without it we would write the same `useEffect` and `useState` code in every page.

**Q: What does Docker Compose do here?**
A: It starts PostgreSQL with pgvector, the backend and the frontend with one command, on a shared network. Volumes keep the database, uploads and model cache when containers restart.

**Q: What is Alembic?**
A: A migration tool. Each schema change is a versioned Python file. `alembic upgrade head` brings any database up to the latest schema safely.
