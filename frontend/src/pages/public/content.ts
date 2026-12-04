// Marketing copy shared by several public pages (kept in one file so it's easy to edit).
import {
  AlertTriangle,
  Bot,
  Building2,
  FileSearch,
  GitCompareArrows,
  HeartPulse,
  Landmark,
  Network,
  Plug,
  ShieldCheck,
  ShoppingBag,
  Truck,
  Wrench,
  Gauge,
  Factory,
  GraduationCap,
  type LucideIcon,
} from 'lucide-react';

export interface Item {
  icon: LucideIcon;
  title: string;
  text: string;
}

export const FEATURES: Item[] = [
  { icon: FileSearch, title: 'Outdated information detection', text: 'Compares every statement with newer documents and flags values, dates and rules that have changed.' },
  { icon: GitCompareArrows, title: 'Conflict detection', text: 'Finds statements across documents that talk about the same topic but say different things.' },
  { icon: Network, title: 'Dependency mapping', text: 'Shows which documents reference or reuse outdated content, so you know the blast radius of every change.' },
  { icon: Gauge, title: 'Risk analysis', text: 'Scores each document and department by severity, business category and number of dependants.' },
  { icon: Wrench, title: 'Corrective actions', text: 'Turns every finding into an assigned, trackable task with priority and due date.' },
  { icon: Bot, title: 'AI knowledge assistant', text: 'Ask questions in plain language and get answers from current documents — with warnings if a source is outdated.' },
  { icon: Plug, title: 'Integrations', text: 'Import web pages automatically or push content from other systems with a secure API key.' },
  { icon: ShieldCheck, title: 'Audit & governance', text: 'Role-based access and a complete audit log of who uploaded, changed or resolved what.' },
];

export const WORKFLOW = [
  { title: 'Ingest', text: 'Upload PDF, DOCX or text, or sync from a URL. Text is extracted and split into passages.' },
  { title: 'Extract', text: 'NLP pulls out structured facts: amounts, percentages, durations, dates and rules.' },
  { title: 'Compare', text: 'Sentence-Transformer embeddings find statements about the same topic across documents.' },
  { title: 'Detect', text: 'Numeric, date and policy comparisons decide which statement is outdated or conflicting.' },
  { title: 'Map impact', text: 'A dependency graph shows every document and department that reuses the stale content.' },
  { title: 'Act', text: 'Risk scores prioritise the work and corrective actions are assigned to document owners.' },
];

export const INDUSTRIES: Item[] = [
  { icon: Landmark, title: 'Banking & finance', text: 'Keep interest rates, fee schedules and KYC procedures consistent across branches and channels.' },
  { icon: HeartPulse, title: 'Healthcare', text: 'Make sure clinical protocols, claim rules and patient guidelines reflect the latest approved version.' },
  { icon: ShoppingBag, title: 'Retail & e-commerce', text: 'Align refund windows, warranty terms and promotions between FAQs, support scripts and policies.' },
  { icon: Truck, title: 'Logistics', text: 'Catch outdated delivery SLAs, carrier rules and safety instructions before they reach drivers.' },
  { icon: Factory, title: 'Manufacturing', text: 'Detect superseded SOPs and quality thresholds in shop-floor work instructions.' },
  { icon: GraduationCap, title: 'Education', text: 'Keep fee structures, admission rules and academic regulations consistent across handbooks.' },
];

export const FAQS = [
  { q: 'What counts as "outdated" knowledge?', a: 'A statement is outdated when a newer document gives a different value, date or rule for the same topic — for example a refund window that changed from 30 to 14 days — or when the text itself says it is deprecated or expired.' },
  { q: 'Which file types are supported?', a: 'PDF (via PyMuPDF), Word DOCX (via python-docx) and plain text. Web pages can be imported through the URL integration, and other systems can push text through the API.' },
  { q: 'How does the AI compare documents?', a: 'Every sentence is converted to a numeric vector with a Sentence-Transformers model. Sentences with similar meaning have similar vectors, so we can find related statements even when the wording differs, then compare the facts inside them.' },
  { q: 'Do I need a paid AI service?', a: 'No. OBKDS uses open-source models that run on your own server. No document content is sent to third-party AI APIs.' },
  { q: 'Who can see and change findings?', a: 'Access is role based: admins, managers, analysts and viewers. Every change is recorded in the audit log.' },
];

export const BENEFITS = [
  { value: '↓ errors', label: 'Fewer decisions made on old rules' },
  { value: 'Minutes', label: 'Instead of weeks of manual review' },
  { value: '100%', label: 'Traceable findings with audit history' },
  { value: 'Open', label: 'Source stack, self-hosted AI' },
];

export const SOLUTIONS: Item[] = [
  { icon: Building2, title: 'Operations', text: 'Keep SOPs and process documents aligned when procedures change.' },
  { icon: ShieldCheck, title: 'Compliance & legal', text: 'Prove that customer-facing content matches current regulation and policy.' },
  { icon: Bot, title: 'Customer support', text: 'Stop agents quoting old prices, refund windows or warranty terms.' },
  { icon: GraduationCap, title: 'HR & training', text: 'Make sure handbooks and training decks reflect the current leave, travel and benefits rules.' },
  { icon: Landmark, title: 'Finance', text: 'Catch outdated approval limits, reimbursement caps and fee schedules.' },
  { icon: AlertTriangle, title: 'Risk management', text: 'Get a live, department-level view of knowledge risk and remediation progress.' },
];
