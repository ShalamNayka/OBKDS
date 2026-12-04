import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, Bot, Send, Sparkles, User } from 'lucide-react';
import { api } from '@/api';
import { Badge, Button, Card, PageHeader, StatusBadge } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { cn, percent } from '@/lib/utils';
import type { AssistantAnswer } from '@/types';

interface Message {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  answer?: AssistantAnswer;
  error?: boolean;
}

// Example questions. Shown translated, but sent in English because the documents are English.
const SUGGESTIONS = [
  'What is the current refund window?',
  'How much is the daily meal allowance for travel?',
  'How many days of annual leave do employees get?',
  'What is the approval limit for purchases?',
];

export default function AssistantPage() {
  const t = useT();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const idRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  const ask = useMutation({
    mutationFn: ({ question, history }: { question: string; history: string[] }) => api.assistant.ask(question, history),
    onSuccess: (answer) => {
      idRef.current += 1;
      setMessages((m) => [...m, { id: idRef.current, role: 'assistant', text: answer.answer, answer }]);
    },
    onError: (e) => {
      idRef.current += 1;
      setMessages((m) => [...m, { id: idRef.current, role: 'assistant', text: e instanceof Error ? e.message : t('Something went wrong.'), error: true }]);
    },
  });

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages, ask.isPending]);

  const send = (question: string) => {
    const q = question.trim();
    if (!q || ask.isPending) return;
    idRef.current += 1;
    setMessages((m) => [...m, { id: idRef.current, role: 'user', text: q }]);
    setInput('');
    // Send the last few questions so the assistant understands follow-ups.
    const history = messages.filter((m) => m.role === 'user').map((m) => m.text).slice(-3);
    ask.mutate({ question: q, history });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };

  return (
    <div className="flex h-[calc(100vh-9rem)] flex-col">
      <PageHeader title={t('AI Knowledge Assistant')} description={t('Ask questions in plain language. Answers come from your documents, with sources and outdated-content warnings.')} />
      <Card className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {messages.length === 0 && (
            <div className="mx-auto max-w-xl py-10 text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-accent-500 text-white">
                <Sparkles className="h-7 w-7" />
              </span>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">{t('How can I help?')}</h2>
              <p className="mt-1 text-sm text-slate-500">{t('I search every passage by meaning, prefer current documents, and warn you when a source is outdated.')}</p>
              <div className="mt-6 grid gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => send(s)} className="rounded-lg border border-slate-200 px-4 py-3 text-left text-sm text-slate-700 hover:border-brand-300 hover:bg-brand-50">
                    {t(s)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={cn('flex gap-3', m.role === 'user' && 'flex-row-reverse')}>
              <span
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                  m.role === 'user' ? 'bg-slate-200 text-slate-600' : 'bg-gradient-to-br from-brand-600 to-accent-500 text-white',
                )}
              >
                {m.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
              </span>
              <div className={cn('max-w-[85%] space-y-3', m.role === 'user' && 'text-right')}>
                <div
                  className={cn(
                    'inline-block whitespace-pre-wrap rounded-2xl px-4 py-3 text-left text-sm',
                    m.role === 'user' ? 'bg-brand-600 text-white' : m.error ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-800',
                  )}
                >
                  {m.text}
                </div>
                {m.answer && (
                  <>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <Badge tone={m.answer.generated_by && m.answer.generated_by !== 'extractive' ? 'brand' : 'gray'}>
                        {m.answer.generated_by && m.answer.generated_by !== 'extractive'
                          ? t('Written by {model} from the sources', { model: m.answer.generated_by })
                          : t('Quoted from documents')}
                      </Badge>
                      <span>{t('Confidence')}</span>
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full bg-accent-500" style={{ width: percent(m.answer.confidence) }} />
                      </div>
                      <span>{percent(m.answer.confidence)}</span>
                    </div>
                    {m.answer.warnings.length > 0 && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-800">
                        {m.answer.warnings.map((w) => (
                          <p key={w} className="flex gap-2">
                            <AlertTriangle className="h-4 w-4 shrink-0" /> {w}
                          </p>
                        ))}
                      </div>
                    )}
                    {m.answer.sources.length > 0 && (
                      <div className="space-y-2 text-left">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('Sources')}</p>
                        {m.answer.sources.slice(0, 6).map((s, i) => (
                          <div key={s.chunk_id} className="rounded-lg border border-slate-200 bg-white p-3">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-semibold text-slate-400">[{i + 1}]</span>
                              <Link to={`/app/documents/${s.document_id}`} className="font-semibold text-brand-700 hover:underline">
                                {s.document_title}
                              </Link>
                              <StatusBadge status={s.document_status} />
                              <Badge tone="teal" className="ml-auto">
                                {percent(s.score)}
                              </Badge>
                            </div>
                            <p className="mt-1.5 text-xs text-slate-600">{s.text}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
          {ask.isPending && (
            <div className="flex gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-accent-500 text-white">
                <Bot className="h-4 w-4" />
              </span>
              <div className="rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-500">{t('Searching your knowledge base…')}</div>
            </div>
          )}
          <div ref={endRef} />
        </div>
        <form onSubmit={onSubmit} className="flex gap-2 border-t border-slate-100 p-4">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('Ask a question about your business knowledge…')}
            className="h-11 flex-1 rounded-lg border-0 px-4 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-500"
            aria-label={t('Question')}
          />
          <Button type="submit" size="lg" disabled={!input.trim()} loading={ask.isPending} aria-label={t('Send')}>
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </Card>
    </div>
  );
}
