// One typed function per backend endpoint. Pages never call fetch() directly;
// they call these functions (usually through TanStack Query hooks).
import { request } from '@/lib/api';
import type {
  ActionStatus,
  AnalysisResult,
  AppSettings,
  AssistantAnswer,
  AuditLog,
  Conflict,
  CorrectiveAction,
  DashboardStats,
  DemoRequest,
  DependencyGraph,
  Document,
  DocumentDetail,
  FindingStatus,
  GlobalSearchResult,
  HealthStatus,
  ImpactResult,
  Integration,
  KnowledgeFact,
  Notification,
  OutdatedItem,
  Paginated,
  RiskOverview,
  Role,
  SearchResult,
  Severity,
  TokenResponse,
  User,
} from '@/types';

export interface DemoRequestInput {
  full_name: string;
  email: string;
  company: string;
  job_role: string;
  company_size: string;
  message?: string;
}

export interface DocumentMetaInput {
  title?: string;
  department?: string;
  category?: string;
  version?: string;
  effective_date?: string; // can be changed but not cleared
  status?: Document['status'];
}

export interface ActionInput {
  title: string;
  description: string;
  document_id?: number | null;
  assigned_to_id?: number | null;
  priority: Severity;
  due_date?: string | null;
}

export interface ActionUpdate {
  title?: string;
  description?: string;
  status?: ActionStatus;
  assigned_to_id?: number | null;
  priority?: Severity;
  due_date?: string | null;
}

export const api = {
  health: () => request<HealthStatus>('/health'),

  auth: {
    login: (email: string, password: string, remember_me = false) =>
      request<TokenResponse>('/auth/login', { method: 'POST', body: { email, password, remember_me } }),
    logout: () => request<{ message: string }>('/auth/logout', { method: 'POST' }),
    register: (data: { full_name: string; email: string; password: string; department?: string }) =>
      request<TokenResponse>('/auth/register', { method: 'POST', body: data }),
    me: () => request<User>('/auth/me'),
    updateMe: (data: { full_name?: string; department?: string }) =>
      request<User>('/auth/me', { method: 'PUT', body: data }),
    changePassword: (current_password: string, new_password: string) =>
      request<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: { current_password, new_password },
      }),
  },

  public: {
    submitDemo: (data: DemoRequestInput) =>
      request<DemoRequest>('/public/demo-requests', { method: 'POST', body: data }),
  },

  dashboard: () => request<DashboardStats>('/dashboard/stats'),
  search: (q: string) => request<GlobalSearchResult>('/search', { query: { q } }),

  documents: {
    list: (params: { search?: string; department?: string; status?: string; page?: number; page_size?: number }) =>
      request<Paginated<Document>>('/documents', { query: params }),
    departments: () => request<string[]>('/documents/departments'),
    get: (id: number) => request<DocumentDetail>(`/documents/${id}`),
    upload: (form: FormData) => request<Document>('/documents/upload', { method: 'POST', body: form }),
    createText: (data: {
      title: string;
      content: string;
      department: string;
      category: string;
      version?: string;
      effective_date: string; // mandatory (YYYY-MM-DD)
    }) => request<Document>('/documents/text', { method: 'POST', body: data }),
    update: (id: number, data: DocumentMetaInput) =>
      request<Document>(`/documents/${id}`, { method: 'PATCH', body: data }),
    remove: (id: number) => request<void>(`/documents/${id}`, { method: 'DELETE' }),
    analyze: (id: number) => request<AnalysisResult>(`/documents/${id}/analyze`, { method: 'POST' }),
  },

  runAnalysis: () => request<AnalysisResult>('/analysis/run', { method: 'POST' }),

  knowledge: {
    facts: (params: { search?: string; fact_type?: string; department?: string; document_id?: number }) =>
      request<KnowledgeFact[]>('/knowledge/facts', { query: params }),
    search: (q: string, limit = 10) => request<SearchResult[]>('/knowledge/search', { query: { q, limit } }),
  },

  assistant: {
    /** `history` = the user's previous questions, so follow-ups like "and international?" work. */
    ask: (question: string, history: string[] = []) =>
      request<AssistantAnswer>('/assistant/ask', { method: 'POST', body: { question, history } }),
  },

  outdated: {
    list: (params: { status?: string; severity?: string; document_id?: number } = {}) =>
      request<OutdatedItem[]>('/outdated', { query: params }),
    update: (id: number, status: FindingStatus) =>
      request<OutdatedItem>(`/outdated/${id}`, { method: 'PATCH', body: { status } }),
  },

  conflicts: {
    list: (params: { status?: string; severity?: string; document_id?: number } = {}) =>
      request<Conflict[]>('/conflicts', { query: params }),
    update: (id: number, status: FindingStatus) =>
      request<Conflict>(`/conflicts/${id}`, { method: 'PATCH', body: { status } }),
  },

  dependencies: {
    graph: () => request<DependencyGraph>('/dependencies/graph'),
    impact: (documentId: number) => request<ImpactResult>(`/dependencies/impact/${documentId}`),
  },

  risk: () => request<RiskOverview>('/risk/overview'),

  actions: {
    list: (status?: string) => request<CorrectiveAction[]>('/actions', { query: { status } }),
    create: (data: ActionInput) => request<CorrectiveAction>('/actions', { method: 'POST', body: data }),
    update: (id: number, data: ActionUpdate) =>
      request<CorrectiveAction>(`/actions/${id}`, { method: 'PATCH', body: data }),
    remove: (id: number) => request<void>(`/actions/${id}`, { method: 'DELETE' }),
  },

  notifications: {
    list: () => request<Notification[]>('/notifications'),
    unreadCount: () => request<{ count: number }>('/notifications/unread-count'),
    markRead: (id: number) => request<Notification>(`/notifications/${id}/read`, { method: 'POST' }),
    markAllRead: () => request<{ updated: number }>('/notifications/read-all', { method: 'POST' }),
  },

  auditLogs: (params: { action?: string; entity_type?: string; page?: number; page_size?: number }) =>
    request<Paginated<AuditLog>>('/audit-logs', { query: params }),

  users: {
    list: () => request<User[]>('/users'),
    create: (data: { full_name: string; email: string; password: string; role: Role; department?: string }) =>
      request<User>('/users', { method: 'POST', body: data }),
    update: (id: number, data: { full_name?: string; role?: Role; department?: string; is_active?: boolean }) =>
      request<User>(`/users/${id}`, { method: 'PATCH', body: data }),
    remove: (id: number) => request<void>(`/users/${id}`, { method: 'DELETE' }),
  },

  settings: {
    get: () => request<AppSettings>('/settings'),
    update: (data: AppSettings) => request<AppSettings>('/settings', { method: 'PUT', body: data }),
  },

  integrations: {
    list: () => request<Integration[]>('/integrations'),
    create: (data: { name: string; type: Integration['type']; config: { url?: string }; department: string; category: string }) =>
      request<Integration>('/integrations', { method: 'POST', body: data }),
    sync: (id: number) => request<Integration>(`/integrations/${id}/sync`, { method: 'POST' }),
    setStatus: (id: number, status: Integration['status']) =>
      request<Integration>(`/integrations/${id}`, { method: 'PATCH', body: { status } }),
    remove: (id: number) => request<void>(`/integrations/${id}`, { method: 'DELETE' }),
  },

  demoRequests: {
    list: () => request<DemoRequest[]>('/demo-requests'),
    update: (id: number, status: DemoRequest['status']) =>
      request<DemoRequest>(`/demo-requests/${id}`, { method: 'PATCH', body: { status } }),
  },
};
