# OBKDS API Contract

Base URL: `/api` (Vite dev server proxies `/api` → `http://localhost:8000`; in Docker, nginx proxies `/api` → `backend:8000`).

Auth: JWT bearer token. Send `Authorization: Bearer <token>` on every request except `/api/auth/login`, `/api/auth/register`, `/api/public/*`, `/api/health` and `/api/integrations/{id}/push`.
Errors: FastAPI style `{ "detail": "message" }` (validation errors: `detail` is an array of `{loc, msg, type}`).
Dates: ISO 8601 strings. `effective_date` is a date (`YYYY-MM-DD`) or null.

Roles: `admin` (everything), `manager` (manage documents/findings/actions), `analyst` (upload, analyse, update findings), `viewer` (read only).

## Shared types

```ts
type Role = 'admin' | 'manager' | 'analyst' | 'viewer';
type Severity = 'low' | 'medium' | 'high' | 'critical';
type RiskLevel = Severity;
type FindingStatus = 'open' | 'resolved' | 'dismissed';

interface UserRef { id: number; full_name: string; }
interface User {
  id: number; email: string; full_name: string; role: Role; department: string | null;
  is_active: boolean; created_at: string; last_login: string | null;
}
interface TokenResponse { access_token: string; token_type: 'bearer'; user: User; }

interface Document {
  id: number; title: string; filename: string | null; file_type: 'pdf' | 'docx' | 'txt' | 'text' | 'web';
  department: string; category: string; version: string; effective_date: string | null;
  status: 'active' | 'outdated' | 'archived'; source: 'upload' | 'text' | 'integration';
  word_count: number; chunk_count: number; risk_score: number; risk_level: RiskLevel;
  processed: boolean; outdated_count: number; conflict_count: number;
  owner: UserRef | null; created_at: string; updated_at: string;
}
interface DocumentDetail extends Document {
  content_text: string;
  facts: KnowledgeFact[];
  outdated_items: OutdatedItem[];
  conflicts: Conflict[];
}
interface Paginated<T> { items: T[]; total: number; page: number; page_size: number; }

interface AnalysisResult {
  documents_analyzed: number; outdated_found: number; conflicts_found: number;
  dependencies_found: number; actions_created: number; duration_ms: number;
}

interface KnowledgeFact {
  id: number; document_id: number; document_title: string; department: string;
  fact_type: 'monetary' | 'percentage' | 'duration' | 'date' | 'count';
  subject: string; value_text: string; value_numeric: number | null; unit: string | null;
  sentence: string; is_outdated: boolean; effective_date: string | null;
}

interface SearchResult {
  chunk_id: number; document_id: number; document_title: string; department: string;
  text: string; score: number; document_status: Document['status']; effective_date: string | null;
}

interface AssistantAnswer {
  answer: string; confidence: number; sources: SearchResult[]; warnings: string[];
}

interface OutdatedItem {
  id: number; document_id: number; document_title: string; department: string;
  statement: string; current_statement: string | null;
  newer_document_id: number | null; newer_document_title: string | null;
  reason: string; detection_method: 'numeric_change' | 'date_change' | 'policy_change' | 'explicit_marker' | 'expired_date' | 'stale_document';
  confidence: number; severity: Severity; status: FindingStatus; detected_at: string;
}

interface Conflict {
  id: number; document_a_id: number; document_a_title: string; document_b_id: number; document_b_title: string;
  statement_a: string; statement_b: string; conflict_type: 'numeric' | 'date' | 'policy' | 'semantic';
  similarity: number; explanation: string; severity: Severity; status: FindingStatus; detected_at: string;
}

interface GraphNode { id: number; title: string; department: string; status: Document['status']; risk_level: RiskLevel; outdated_count: number; }
interface GraphEdge { id: number; source: number; target: number; relation_type: 'references' | 'reuses_content' | 'similar_topic'; strength: number; }

interface CorrectiveAction {
  id: number; title: string; description: string; source_type: 'outdated' | 'conflict' | 'manual';
  source_id: number | null; document_id: number | null; document_title: string | null;
  assigned_to: UserRef | null; priority: Severity; status: 'pending' | 'in_progress' | 'completed';
  due_date: string | null; created_at: string; completed_at: string | null;
}

interface Notification {
  id: number; title: string; message: string; type: 'info' | 'warning' | 'critical' | 'success';
  link: string | null; is_read: boolean; created_at: string;
}

interface AuditLog {
  id: number; user_name: string | null; action: string; entity_type: string; entity_id: number | null;
  details: Record<string, unknown>; created_at: string;
}

interface Integration {
  id: number; name: string; type: 'web_url' | 'api_push'; status: 'active' | 'error' | 'paused';
  config: { url?: string }; department: string; category: string;
  last_sync_at: string | null; documents_synced: number; last_error: string | null;
  api_key: string | null; created_at: string;
}

interface DemoRequest {
  id: number; full_name: string; email: string; company: string; job_role: string;
  company_size: string; message: string | null; status: 'new' | 'contacted' | 'closed'; created_at: string;
}

interface AppSettings {
  similarity_threshold: number;   // 0..1, sentence similarity to compare statements (default 0.6)
  duplicate_threshold: number;    // 0..1, near-duplicate = content reuse (default 0.9)
  stale_after_days: number;       // documents older than this are flagged stale (default 730)
  auto_analyze: boolean;          // analyse automatically after upload (default true)
  notify_on_critical: boolean;    // create notifications for high/critical findings (default true)
}
```

## Endpoints

### Health / public
| Method | Path | Body | Response |
|---|---|---|---|
| GET | /api/health | – | `{status:'ok', database:'ok', embedding_model:string}` |
| POST | /api/public/demo-requests | `{full_name,email,company,job_role,company_size,message?}` | `DemoRequest` (201) |

### Auth
| Method | Path | Body | Response |
|---|---|---|---|
| POST | /api/auth/register | `{full_name,email,password,department?}` (password ≥ 8 chars) | `TokenResponse` (201). New users get role `analyst`. |
| POST | /api/auth/login | `{email,password}` | `TokenResponse` (401 on bad credentials) |
| GET | /api/auth/me | – | `User` |
| PUT | /api/auth/me | `{full_name?, department?}` | `User` |
| POST | /api/auth/change-password | `{current_password,new_password}` | `{message}` |

### Dashboard
GET /api/dashboard/stats →
```ts
{
  total_documents: number; processed_documents: number; outdated_count: number; conflict_count: number;
  open_actions: number; high_risk_documents: number; knowledge_health_score: number; // 0..100
  documents_by_department: { department: string; count: number }[];
  findings_trend: { date: string; outdated: number; conflicts: number }[]; // last 14 days
  risk_distribution: { level: RiskLevel; count: number }[];
  top_risk_documents: { id: number; title: string; department: string; risk_score: number; risk_level: RiskLevel }[];
  recent_activity: AuditLog[];
}
```

### Global search
GET /api/search?q=text → `{ documents: Document[]; outdated: OutdatedItem[]; conflicts: Conflict[] }` (max 5 each)

### Documents
| Method | Path | Body | Response |
|---|---|---|---|
| GET | /api/documents?search=&department=&status=&page=1&page_size=20 | – | `Paginated<Document>` |
| GET | /api/documents/departments | – | `string[]` (distinct departments) |
| POST | /api/documents/upload | multipart: `file` (pdf/docx/txt, ≤ 20 MB), `title?`, `department`, `category`, `version?`, `effective_date?` | `Document` (201) |
| POST | /api/documents/text | `{title, content, department, category, version?, effective_date?}` | `Document` (201) |
| GET | /api/documents/{id} | – | `DocumentDetail` |
| PATCH | /api/documents/{id} | `{title?, department?, category?, version?, effective_date?, status?}` | `Document` |
| DELETE | /api/documents/{id} | – | 204 |
| GET | /api/documents/{id}/download | – | original file (or .txt of content) |
| POST | /api/documents/{id}/analyze | – | `AnalysisResult` |
| POST | /api/analysis/run | – | `AnalysisResult` (re-analyses every document) |

### Knowledge
| GET | /api/knowledge/facts?search=&fact_type=&department=&document_id= | – | `KnowledgeFact[]` (max 500) |
| GET | /api/knowledge/search?q=&limit=10 | – | `SearchResult[]` (semantic search) |

### AI assistant
POST /api/assistant/ask `{question: string}` → `AssistantAnswer`

### Findings
| GET | /api/outdated?status=&severity=&document_id= | – | `OutdatedItem[]` |
| PATCH | /api/outdated/{id} | `{status}` | `OutdatedItem` |
| GET | /api/conflicts?status=&severity=&document_id= | – | `Conflict[]` |
| PATCH | /api/conflicts/{id} | `{status}` | `Conflict` |

### Dependencies
GET /api/dependencies/graph → `{ nodes: GraphNode[]; edges: GraphEdge[] }`
GET /api/dependencies/impact/{document_id} → `{ document_id: number; affected: { id: number; title: string; department: string; relation_type: string; depth: number }[] }`

### Risk
GET /api/risk/overview →
```ts
{
  overall_score: number; // 0..100, higher = more risk
  by_department: { department: string; score: number; documents: number; findings: number }[];
  documents: { id: number; title: string; department: string; risk_score: number; risk_level: RiskLevel;
               outdated_count: number; conflict_count: number; dependent_count: number; factors: string[] }[];
}
```

### Corrective actions
| GET | /api/actions?status= | – | `CorrectiveAction[]` |
| POST | /api/actions | `{title, description, document_id?, assigned_to_id?, priority, due_date?}` | `CorrectiveAction` (201) |
| PATCH | /api/actions/{id} | `{title?, description?, status?, assigned_to_id?, priority?, due_date?}` | `CorrectiveAction` |
| DELETE | /api/actions/{id} | – | 204 |

### Notifications
| GET | /api/notifications | – | `Notification[]` (latest 100) |
| GET | /api/notifications/unread-count | – | `{count: number}` |
| POST | /api/notifications/{id}/read | – | `Notification` |
| POST | /api/notifications/read-all | – | `{updated: number}` |

### Audit logs (admin, manager)
GET /api/audit-logs?action=&entity_type=&page=1&page_size=50 → `Paginated<AuditLog>`

### Users (admin)
| GET | /api/users | – | `User[]` (any logged-in user may list — used for assignee pickers) |
| POST | /api/users | `{full_name,email,password,role,department?}` | `User` (201) |
| PATCH | /api/users/{id} | `{full_name?, role?, department?, is_active?}` | `User` |
| DELETE | /api/users/{id} | – | 204 |

### Settings
| GET | /api/settings | – | `AppSettings` |
| PUT | /api/settings (admin) | `AppSettings` | `AppSettings` |

### Integrations
| GET | /api/integrations | – | `Integration[]` |
| POST | /api/integrations | `{name, type, config:{url?}, department, category}` | `Integration` (201) |
| POST | /api/integrations/{id}/sync | – | `Integration` (web_url: fetches the page, extracts text, creates/updates a document) |
| PATCH | /api/integrations/{id} | `{status}` | `Integration` |
| DELETE | /api/integrations/{id} | – | 204 |
| POST | /api/integrations/{id}/push | header `X-Integration-Key: <api_key>`, body `{title, content, effective_date?, version?}` | `Document` (201) — for external systems |

### Demo requests (admin, manager)
| GET | /api/demo-requests | – | `DemoRequest[]` |
| PATCH | /api/demo-requests/{id} | `{status}` | `DemoRequest` |

## Seed accounts
- `admin@obkds.com` / `Admin@123` (admin)
- `analyst@obkds.com` / `Analyst@123` (analyst)
