/**
 * Everything the video SAYS or SHOWS as text. Edit wording and caption timing here
 * without touching the animation code.
 *
 * Caption times are in seconds from the start of the video. Keep them inside the
 * scene windows from video.config.ts:
 *   hook 0-10 · problem 10-30 · reveal 30-40 · solution 40-55
 *   howItWorks 55-75 · connections 75-90 · integrations 90-100 · endCard 100-110
 */

export const SITE_URL = 'obkds.app';

/** How the text-to-speech voice should say words it would mispronounce (used by npm run video:audio). */
export const PRONUNCIATION: Record<string, string> = {
  OBKDS: 'O. B. K. D. S.',
  FAQs: 'F.A.Qs',
  API: 'A.P.I.',
};

/** Full voice-over per scene (for recording the VO track). */
export const VOICE_OVER = {
  hook: 'Every year, your company rewrites its policies: refund windows, travel allowances, security rules.',
  problem:
    'But the old versions never disappear. They live on in FAQs, scripts and training guides, and your teams keep giving customers and employees the wrong answers.',
  reveal: "There's no single source of truth for what's current… until OBKDS.",
  solution: 'OBKDS connects your policies, procedures and FAQs into one living, verified knowledge base.',
  howItWorks: "It extracts every fact, compares statements by meaning, flags what's outdated or conflicting, scores the risk and assigns the fix.",
  connections: 'Upload files, sync web pages or push content from any system through a secure API.',
  integrations: "OBKDS doesn't change your workflow, it enhances it.",
  endCard: "Stop making decisions on yesterday's rules. OBKDS.",
} as const;

export interface Caption {
  start: number;
  end: number;
  text: string;
}

/** Bottom-centred captions, synced to the voice-over. */
export const CAPTIONS: Caption[] = [
  { start: 0.6, end: 4.8, text: 'Every year, your company rewrites its policies:' },
  { start: 4.8, end: 9.4, text: 'refund windows, travel allowances, security rules.' },
  { start: 10.6, end: 15.2, text: 'But the old versions never disappear.' },
  { start: 15.2, end: 21.4, text: 'They live on in FAQs, scripts and training guides,' },
  { start: 21.4, end: 29.2, text: 'and your teams keep giving customers and employees the wrong answers.' },
  { start: 30.6, end: 35.4, text: "There's no single source of truth for what's current…" },
  { start: 35.4, end: 39.4, text: '…until OBKDS.' },
  { start: 40.6, end: 47.0, text: 'OBKDS connects your policies, procedures and FAQs' },
  { start: 47.0, end: 54.4, text: 'into one living, verified knowledge base.' },
  { start: 55.6, end: 61.0, text: 'It extracts every fact, compares statements by meaning,' },
  { start: 61.0, end: 67.4, text: "flags what's outdated or conflicting," },
  { start: 67.4, end: 74.4, text: 'scores the risk and assigns the fix.' },
  { start: 75.6, end: 82.0, text: 'Upload files, sync web pages' },
  { start: 82.0, end: 89.4, text: 'or push content from any system through a secure API.' },
  { start: 90.6, end: 99.4, text: "OBKDS doesn't change your workflow, it enhances it." },
  { start: 100.6, end: 105.0, text: "Stop making decisions on yesterday's rules." },
  { start: 105.0, end: 109.6, text: 'OBKDS.' },
];

/** On-screen text used by the scenes. */
export const ON_SCREEN = {
  hook: {
    eyebrow: 'Every year',
    headline: 'Your policies change.',
    chips: ['Refund windows', 'Travel allowances', 'Security rules'],
  },
  problem: {
    sources: ['Refund policy.pdf', 'Employee handbook', 'Support FAQ', 'Training slides', 'Intranet page', 'Call script', 'Onboarding guide', 'Email template'],
    pairs: [
      { label: 'Refund window', old: '30 days', current: '14 days' },
      { label: 'Meal allowance', old: '$50/day', current: '$90/day' },
      { label: 'Password length', old: '8 characters', current: '12 characters' },
    ],
    question: 'Which one is right?',
  },
  reveal: { wordmark: 'OBKDS', tagline: 'One source of truth for what is current.' },
  solution: {
    headline: 'One living, verified knowledge base',
    documents: ['Refund Policy', 'Employee Handbook', 'Support FAQ', 'Travel Policy', 'Security Standard', 'Training Guide'],
    departments: ['HR', 'Finance', 'IT Security', 'Customer Service', 'Compliance'],
  },
  howItWorks: {
    hubTitle: 'AI Detection Engine',
    hubSubtitle: 'Extract · Compare · Flag · Score · Assign',
    features: [
      'Outdated Information Detection',
      'Conflict Detection',
      'Dependency Mapping',
      'Risk Analysis',
      'Corrective Actions',
      'AI Knowledge Assistant',
    ],
    finding: { old: 'Refunds within 30 days', current: '14 days', severity: 'High', confidence: '98% confidence' },
  },
  connections: {
    core: 'AI core',
    inputsLabel: 'Bring knowledge in',
    outputsLabel: 'Get answers out',
    inputs: ['PDF', 'DOCX', 'TXT / pasted text', 'Web page URL sync', 'REST API push'],
    outputs: ['Semantic search', 'Audit logs', 'Notifications'],
  },
  integrations: {
    headline: "Doesn't change your workflow.",
    highlight: 'Enhances it.',
    tiles: ['PDF', 'DOCX', 'TXT', 'Web URL', 'API key', 'Dashboard', 'Risk gauge', 'Task checklist', 'Audit log', 'Alerts', 'Assistant', 'Security'],
  },
  endCard: {
    wordmark: 'OBKDS',
    subline: 'Self-hosted · Open-source AI · No document data leaves your server.',
  },
} as const;

/** The captions as a WebVTT file (used for the CC button on the website's MP4 player). */
export function captionsToVtt(captions: Caption[] = CAPTIONS): string {
  const ts = (s: number) => {
    const ms = Math.round(s * 1000);
    const pad = (n: number, w = 2) => String(n).padStart(w, '0');
    return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
  };
  return ['WEBVTT', '', ...captions.flatMap((c, i) => [String(i + 1), `${ts(c.start)} --> ${ts(c.end)}`, c.text, ''])].join('\n');
}
