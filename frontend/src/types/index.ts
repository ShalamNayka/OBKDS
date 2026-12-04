// Shared TypeScript types. These mirror the backend's Pydantic schemas
// (see docs/API_CONTRACT.md) so the compiler catches mismatched field names.

export type Role = 'admin' | 'manager' | 'analyst' | 'viewer';
export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type RiskLevel = Severity;
export type FindingStatus = 'open' | 'resolved' | 'dismissed';
export type DocumentStatus = 'active' | 'outdated' | 'archived';

export interface UserRef {
  id: number;
  full_name: string;
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: Role;
  department: string | null;
  is_active: boolean;
  created_at: string;
  last_login: string | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: 'bearer';
  user: User;
}

export interface Document {
  id: number;
  title: string;
  filename: string | null;
  file_type: 'pdf' | 'docx' | 'txt' | 'text' | 'web';
  department: string;
  category: string;
  version: string;
  effective_date: string | null;
  status: DocumentStatus;
  source: 'upload' | 'text' | 'integration';
  word_count: number;
  chunk_count: number;
  risk_score: number;
  risk_level: RiskLevel;
  processed: boolean;
  outdated_count: number;
  conflict_count: number;
  owner: UserRef | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentDetail extends Document {
  content_text: string;
  facts: KnowledgeFact[];
  outdated_items: OutdatedItem[];
  conflicts: Conflict[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface AnalysisResult {
  documents_analyzed: number;
  outdated_found: number;
  conflicts_found: number;
  dependencies_found: number;
  actions_created: number;
  duration_ms: number;
}

export type FactType = 'monetary' | 'percentage' | 'duration' | 'date' | 'count';

export interface KnowledgeFact {
  id: number;
  document_id: number;
  document_title: string;
  department: string;
  fact_type: FactType;
  subject: string;
  value_text: string;
  value_numeric: number | null;
  unit: string | null;
  sentence: string;
  is_outdated: boolean;
  effective_date: string | null;
}

export interface SearchResult {
  chunk_id: number;
  document_id: number;
  document_title: string;
  department: string;
  text: string;
  score: number;
  document_status: DocumentStatus;
  effective_date: string | null;
}

export interface AssistantAnswer {
  answer: string;
  confidence: number;
  sources: SearchResult[];
  warnings: string[];
  /** "extractive" = quoted from documents; otherwise the AI model that wrote the answer. */
  generated_by?: string;
}

export type DetectionMethod =
  | 'numeric_change'
  | 'date_change'
  | 'policy_change'
  | 'explicit_marker'
  | 'expired_date'
  | 'stale_document';

export interface OutdatedItem {
  id: number;
  document_id: number;
  document_title: string;
  department: string;
  statement: string;
  current_statement: string | null;
  newer_document_id: number | null;
  newer_document_title: string | null;
  reason: string;
  detection_method: DetectionMethod;
  confidence: number;
  severity: Severity;
  status: FindingStatus;
  detected_at: string;
}

export interface Conflict {
  id: number;
  document_a_id: number;
  document_a_title: string;
  document_b_id: number;
  document_b_title: string;
  statement_a: string;
  statement_b: string;
  conflict_type: 'numeric' | 'date' | 'policy' | 'semantic';
  similarity: number;
  explanation: string;
  severity: Severity;
  status: FindingStatus;
  detected_at: string;
}

export interface GraphNode {
  id: number;
  title: string;
  department: string;
  status: DocumentStatus;
  risk_level: RiskLevel;
  outdated_count: number;
}

export type RelationType = 'references' | 'reuses_content' | 'similar_topic';

export interface GraphEdge {
  id: number;
  source: number;
  target: number;
  relation_type: RelationType;
  strength: number;
}

export interface DependencyGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface ImpactResult {
  document_id: number;
  affected: { id: number; title: string; department: string; relation_type: string; depth: number }[];
}

export type ActionStatus = 'pending' | 'in_progress' | 'completed';

export interface CorrectiveAction {
  id: number;
  title: string;
  description: string;
  source_type: 'outdated' | 'conflict' | 'manual';
  source_id: number | null;
  document_id: number | null;
  document_title: string | null;
  assigned_to: UserRef | null;
  priority: Severity;
  status: ActionStatus;
  due_date: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface Notification {
  id: number;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'critical' | 'success';
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: number;
  user_name: string | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface Integration {
  id: number;
  name: string;
  type: 'web_url' | 'api_push';
  status: 'active' | 'error' | 'paused';
  config: { url?: string };
  department: string;
  category: string;
  last_sync_at: string | null;
  documents_synced: number;
  last_error: string | null;
  api_key: string | null;
  created_at: string;
}

export interface DemoRequest {
  id: number;
  full_name: string;
  email: string;
  company: string;
  job_role: string;
  company_size: string;
  message: string | null;
  status: 'new' | 'contacted' | 'closed';
  created_at: string;
}

export interface AppSettings {
  similarity_threshold: number;
  duplicate_threshold: number;
  stale_after_days: number;
  auto_analyze: boolean;
  notify_on_critical: boolean;
}

export interface DashboardStats {
  total_documents: number;
  processed_documents: number;
  outdated_count: number;
  conflict_count: number;
  open_actions: number;
  high_risk_documents: number;
  knowledge_health_score: number;
  documents_by_department: { department: string; count: number }[];
  findings_trend: { date: string; outdated: number; conflicts: number }[];
  risk_distribution: { level: RiskLevel; count: number }[];
  top_risk_documents: { id: number; title: string; department: string; risk_score: number; risk_level: RiskLevel }[];
  recent_activity: AuditLog[];
}

export interface GlobalSearchResult {
  documents: Document[];
  outdated: OutdatedItem[];
  conflicts: Conflict[];
}

export interface RiskDocument {
  id: number;
  title: string;
  department: string;
  risk_score: number;
  risk_level: RiskLevel;
  outdated_count: number;
  conflict_count: number;
  dependent_count: number;
  factors: string[];
}

export interface RiskOverview {
  overall_score: number;
  by_department: { department: string; score: number; documents: number; findings: number }[];
  documents: RiskDocument[];
}

export interface HealthStatus {
  status: string;
  database: string;
  embedding_model: string;
}
