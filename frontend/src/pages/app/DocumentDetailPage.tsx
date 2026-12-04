import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { useFindingMutations } from '@/hooks/useFindingMutations';
import { describeAnalysis } from '@/hooks/useRunAnalysis';
import { downloadFile } from '@/lib/api';
import { ConflictCard, OutdatedCard } from '@/components/FindingCards';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Select,
  SeverityBadge,
  Spinner,
  StatusBadge,
  TBody,
  THead,
  Table,
  Td,
  Th,
  Tr,
  toast,
} from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { useFormValidation } from '@/lib/useFormValidation';
import { cn, formatDate, formatDateTime, titleCase } from '@/lib/utils';
import { validateDocMeta } from './documentValidation';
import type { DocumentDetail } from '@/types';
import { CATEGORIES, DEPARTMENTS, toTranslatedOptions } from './documentOptions';

type Tab = 'content' | 'facts' | 'findings';

function EditModal({ doc, open, onClose }: { doc: DocumentDetail; open: boolean; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [form, setFormState] = useState({
    title: doc.title,
    department: doc.department,
    category: doc.category,
    version: doc.version,
    effective_date: doc.effective_date ?? '',
    status: doc.status,
  });
  // same title / mandatory-date rules as Upload and Paste text
  const { errors, onChange, onBlur, validateAll, reset } = useFormValidation(validateDocMeta<typeof form>);
  const setForm = (next: typeof form) => {
    setFormState(next);
    onChange(next);
  };
  useEffect(() => {
    if (!open) return;
    reset();
    setFormState({
        title: doc.title,
        department: doc.department,
        category: doc.category,
        version: doc.version,
        effective_date: doc.effective_date ?? '',
        status: doc.status,
      });
  }, [open, doc, reset]);
  const save = useMutation({
    mutationFn: () => api.documents.update(doc.id, { ...form, title: form.title.trim() }),
    onSuccess: () => {
      toast.success(t('Document updated.'));
      void qc.invalidateQueries({ queryKey: ['document', doc.id] });
      void qc.invalidateQueries({ queryKey: ['documents'] });
      onClose();
    },
    onError: (e) => toast.fromError(e),
  });
  const deptOptions = toTranslatedOptions(Array.from(new Set([...DEPARTMENTS, doc.department])), t);
  const catOptions = toTranslatedOptions(Array.from(new Set([...CATEGORIES, doc.category])), t);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Edit document details')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => validateAll(form) && save.mutate()} loading={save.isPending}>
            {t('Save')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Input
            label={t('Title')}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            onBlur={() => onBlur('title', form)}
            error={errors.title}
            maxLength={300}
            aria-required
          />
        </div>
        <Select label={t('Department')} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} options={deptOptions} />
        <Select label={t('Category')} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} options={catOptions} />
        <Input label={t('Version')} value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} />
        <Input
          label={t('Effective date')}
          type="date"
          value={form.effective_date}
          onChange={(e) => setForm({ ...form, effective_date: e.target.value })}
          onBlur={() => onBlur('effective_date', form)}
          error={errors.effective_date}
          aria-required
        />
        <Select
          label={t('Status')}
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value as DocumentDetail['status'] })}
          options={[
            { value: 'active', label: t('Active') },
            { value: 'outdated', label: t('Outdated') },
            { value: 'archived', label: t('Archived') },
          ]}
        />
      </div>
    </Modal>
  );
}

export default function DocumentDetailPage() {
  const t = useT();
  const id = Number(useParams().id);
  const { can } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('findings');
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { outdated, conflict } = useFindingMutations();

  const { data: doc, isLoading, error, refetch } = useQuery({
    queryKey: ['document', id],
    queryFn: () => api.documents.get(id),
    enabled: Number.isFinite(id),
  });

  const analyze = useMutation({
    mutationFn: () => api.documents.analyze(id),
    onSuccess: (r) => {
      toast.success(describeAnalysis(r, t));
      void qc.invalidateQueries();
    },
    onError: (e) => toast.fromError(e),
  });

  const remove = useMutation({
    mutationFn: () => api.documents.remove(id),
    onSuccess: () => {
      toast.success(t('Document deleted.'));
      void qc.invalidateQueries();
      navigate('/app/documents');
    },
    onError: (e) => toast.fromError(e),
  });

  if (isLoading) return <Spinner />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!doc) return null;

  const openFindings = doc.outdated_items.length + doc.conflicts.length;
  // Split around {title} so the document name can be bold and the word order stays natural per language.
  const [deleteBefore, deleteAfter] = t('You are about to delete {title}.').split('{title}');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <Link to="/app/documents" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
            <ArrowLeft className="h-4 w-4" /> {t('All documents')}
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{doc.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <StatusBadge status={doc.status} />
            <SeverityBadge severity={doc.risk_level} />
            <Badge>{doc.file_type.toUpperCase()}</Badge>
            <span>
              {doc.department} · {doc.category} · v{doc.version}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => downloadFile(`/documents/${doc.id}/download`, doc.filename ?? `${doc.title}.txt`).catch(toast.fromError)}>
            <Download className="h-4 w-4" /> {t('Download')}
          </Button>
          {can('analyst') && (
            <>
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" /> {t('Edit')}
              </Button>
              <Button onClick={() => analyze.mutate()} loading={analyze.isPending}>
                <RefreshCw className="h-4 w-4" /> {t('Re-analyse')}
              </Button>
            </>
          )}
          {can('manager') && (
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" /> {t('Delete')}
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          [t('Effective date'), formatDate(doc.effective_date)],
          [t('Risk score'), `${Math.round(doc.risk_score)} / 100`],
          [t('Words · passages'), `${doc.word_count.toLocaleString()} · ${doc.chunk_count}`],
          [t('Owner · updated'), `${doc.owner?.full_name ?? '—'} · ${formatDateTime(doc.updated_at)}`],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-xs font-medium text-slate-500">{label}</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex gap-1 border-b border-slate-100 px-3">
          {(
            [
              ['findings', t('Findings ({count})', { count: openFindings })],
              ['facts', t('Extracted facts ({count})', { count: doc.facts.length })],
              ['content', t('Content')],
            ] as [Tab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={cn(
                '-mb-px border-b-2 px-3 py-3 text-sm font-medium',
                tab === key ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'content' && (
          <CardBody>
            <pre className="max-h-[600px] overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-4 font-sans text-sm leading-6 text-slate-700">
              {doc.content_text || t('No text content.')}
            </pre>
          </CardBody>
        )}

        {tab === 'facts' &&
          (doc.facts.length === 0 ? (
            <EmptyState title={t('No facts extracted')} description={t('Facts are amounts, percentages, durations, dates and counts found in the text.')} />
          ) : (
            <Table>
              <THead>
                <tr>
                  <Th>{t('Type')}</Th>
                  <Th>{t('Subject')}</Th>
                  <Th>{t('Value')}</Th>
                  <Th>{t('Sentence')}</Th>
                </tr>
              </THead>
              <TBody>
                {doc.facts.map((f) => (
                  <Tr key={f.id} className={cn(f.is_outdated && 'bg-rose-50/60')}>
                    <Td>
                      <Badge tone="brand">{t(titleCase(f.fact_type))}</Badge>
                    </Td>
                    <Td className="font-medium text-slate-900">{f.subject}</Td>
                    <Td className="whitespace-nowrap font-mono text-xs">{f.value_text}</Td>
                    <Td className="max-w-xl text-xs">
                      {f.sentence}
                      {f.is_outdated && <Badge tone="red" className="ml-2">{t('Outdated')}</Badge>}
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          ))}

        {tab === 'findings' && (
          <CardBody className="space-y-4 bg-slate-50/50">
            {openFindings === 0 && <EmptyState title={t('No findings for this document')} description={t('No outdated or conflicting statements were detected.')} />}
            {doc.outdated_items.length > 0 && <CardHeader title={t('Outdated statements')} className="border-0 px-0 py-0" />}
            {doc.outdated_items.map((o) => (
              <OutdatedCard key={o.id} item={o} canEdit={can('analyst')} onStatus={(s) => outdated.mutate({ id: o.id, status: s })} busy={outdated.isPending} />
            ))}
            {doc.conflicts.length > 0 && <CardHeader title={t('Conflicts')} className="border-0 px-0 py-0" />}
            {doc.conflicts.map((c) => (
              <ConflictCard key={c.id} item={c} canEdit={can('analyst')} onStatus={(s) => conflict.mutate({ id: c.id, status: s })} busy={conflict.isPending} />
            ))}
          </CardBody>
        )}
      </Card>

      <EditModal doc={doc} open={editOpen} onClose={() => setEditOpen(false)} />
      <Modal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('Delete document?')}
        description={t('This permanently removes the document, its passages and all related findings.')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              {t('Cancel')}
            </Button>
            <Button variant="danger" onClick={() => remove.mutate()} loading={remove.isPending}>
              {t('Delete')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {deleteBefore}
          <b>{doc.title}</b>
          {deleteAfter}
        </p>
      </Modal>
    </div>
  );
}
