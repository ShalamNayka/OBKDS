import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { ClipboardPaste, FileText, Search, UploadCloud, X } from 'lucide-react';
import { api } from '@/api';
import { useAuth } from '@/context/AuthContext';
import { useDebounce } from '@/hooks/useDebounce';
import { usePageState } from '@/hooks/usePagination';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Pagination,
  Select,
  SeverityBadge,
  Spinner,
  StatusBadge,
  TBody,
  THead,
  Table,
  Td,
  Th,
  Textarea,
  Tr,
  toast,
} from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { cn, formatDate } from '@/lib/utils';
import { useFormValidation, type FormErrors } from '@/lib/useFormValidation';
import { CATEGORIES, DEPARTMENTS, toOptions, toTranslatedOptions } from './documentOptions';
import { titleFromFileName, validateDocMeta } from './documentValidation';

const ACCEPTED = ['.pdf', '.docx', '.txt'];
const MAX_BYTES = 20 * 1024 * 1024;

interface Meta {
  title: string;
  department: string;
  category: string;
  version: string;
  effective_date: string;
}
const EMPTY_META: Meta = { title: '', department: 'Operations', category: 'Policy', version: '1.0', effective_date: '' };

function MetaFields({
  meta,
  setMeta,
  errors,
  onBlur,
}: {
  meta: Meta;
  setMeta: (m: Meta) => void;
  errors: FormErrors<Meta>;
  onBlur: (field: keyof Meta) => void;
}) {
  const t = useT();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Input
          label={t('Title')}
          value={meta.title}
          onChange={(e) => setMeta({ ...meta, title: e.target.value })}
          onBlur={() => onBlur('title')}
          error={errors.title}
          maxLength={300}
          aria-required
        />
      </div>
      <Select label={t('Department')} value={meta.department} onChange={(e) => setMeta({ ...meta, department: e.target.value })} options={toTranslatedOptions(DEPARTMENTS, t)} />
      <Select label={t('Category')} value={meta.category} onChange={(e) => setMeta({ ...meta, category: e.target.value })} options={toTranslatedOptions(CATEGORIES, t)} />
      <Input label={t('Version')} value={meta.version} onChange={(e) => setMeta({ ...meta, version: e.target.value })} />
      <Input
        label={t('Effective date')}
        type="date"
        value={meta.effective_date}
        onChange={(e) => setMeta({ ...meta, effective_date: e.target.value })}
        onBlur={() => onBlur('effective_date')}
        error={errors.effective_date}
        hint={t('Used to decide which document is newer')}
        aria-required
      />
    </div>
  );
}

function UploadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMetaState] = useState<Meta>(EMPTY_META);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { errors, onChange, onBlur, validateAll, reset } = useFormValidation(validateDocMeta<Meta>);
  const setMeta = (next: Meta) => {
    setMetaState(next);
    onChange(next);
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase();
    if (!ACCEPTED.includes(ext)) return setError(t('Only PDF, DOCX and TXT files are supported.'));
    if (f.size > MAX_BYTES) return setError(t('File is larger than 20 MB.'));
    setError(null);
    setFile(f);
    // prefill the (mandatory) title from the file name; the user can still change it
    if (!meta.title.trim()) setMeta({ ...meta, title: titleFromFileName(f.name) });
  };

  const upload = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append('file', file as File);
      form.append('title', meta.title.trim());
      form.append('department', meta.department);
      form.append('category', meta.category);
      if (meta.version) form.append('version', meta.version);
      form.append('effective_date', meta.effective_date);
      return api.documents.upload(form);
    },
    onSuccess: (doc) => {
      toast.success(doc.processed ? t('"{title}" uploaded and analysed.', { title: doc.title }) : t('"{title}" uploaded.', { title: doc.title }));
      void qc.invalidateQueries();
      setFile(null);
      setMetaState(EMPTY_META);
      reset();
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : t('Upload failed')),
  });

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files[0]);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Upload document')}
      description={t('PDF, DOCX or TXT up to 20 MB. The document is analysed automatically.')}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => validateAll(meta) && upload.mutate()} disabled={!file} loading={upload.isPending}>
            {t('Upload & analyse')}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition',
            dragging ? 'border-brand-500 bg-brand-50' : 'border-slate-300 hover:border-brand-400 hover:bg-slate-50',
          )}
        >
          <UploadCloud className="h-10 w-10 text-brand-500" />
          <p className="mt-3 text-sm font-medium text-slate-900">{t('Drag & drop a file here, or click to browse')}</p>
          <p className="mt-1 text-xs text-slate-500">{t('Supported: {types}', { types: ACCEPTED.join(', ') })}</p>
          <input ref={inputRef} type="file" accept={ACCEPTED.join(',')} className="hidden" onChange={(e) => pick(e.target.files?.[0])} data-testid="file-input" />
        </div>
        {file && (
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 px-4 py-3">
            <FileText className="h-5 w-5 text-brand-600" />
            <span className="flex-1 truncate text-sm text-slate-800">{file.name}</span>
            <span className="text-xs text-slate-500">{(file.size / 1024).toFixed(0)} KB</span>
            <button onClick={() => setFile(null)} aria-label={t('Remove file')} className="text-slate-400 hover:text-slate-600">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <MetaFields meta={meta} setMeta={setMeta} errors={errors} onBlur={(f) => onBlur(f, meta)} />
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
      </div>
    </Modal>
  );
}

function PasteTextModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const qc = useQueryClient();
  const [meta, setMetaState] = useState<Meta>(EMPTY_META);
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { errors, onChange, onBlur, validateAll, reset } = useFormValidation(validateDocMeta<Meta>);
  const setMeta = (next: Meta) => {
    setMetaState(next);
    onChange(next);
  };
  const create = useMutation({
    mutationFn: () =>
      api.documents.createText({
        title: meta.title.trim(),
        content,
        department: meta.department,
        category: meta.category,
        version: meta.version || undefined,
        effective_date: meta.effective_date,
      }),
    onSuccess: (doc) => {
      toast.success(t('"{title}" created.', { title: doc.title }));
      void qc.invalidateQueries();
      setMetaState(EMPTY_META);
      reset();
      setContent('');
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : t('Failed')),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const metaValid = validateAll(meta); // inline errors under Title / Effective date
    if (content.trim().length < 20) return setError(t('Please paste at least 20 characters of content.'));
    if (!metaValid) return setError(null);
    setError(null);
    create.mutate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Paste text')}
      description={t('Create a document from text, e.g. an email announcement or FAQ.')}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button type="submit" form="paste-form" loading={create.isPending}>
            {t('Create & analyse')}
          </Button>
        </>
      }
    >
      <form id="paste-form" onSubmit={submit} className="space-y-5">
        <MetaFields meta={meta} setMeta={setMeta} errors={errors} onBlur={(f) => onBlur(f, meta)} />
        <Textarea label={t('Content')} rows={10} value={content} onChange={(e) => setContent(e.target.value)} placeholder={t('Paste the document text here…')} />
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

export default function DocumentsPage() {
  const t = useT();
  const { can } = useAuth();
  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const debounced = useDebounce(search, 300);
  // server-side pagination; a new search / filter goes back to page 1
  const { page, setPage, pageSize, setPageSize } = usePageState('documents', 20, [debounced, department, status]);

  const { data: departments } = useQuery({ queryKey: ['departments'], queryFn: api.documents.departments });
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['documents', debounced, department, status, page, pageSize],
    queryFn: () => api.documents.list({ search: debounced, department, status, page, page_size: pageSize }),
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <PageHeader
        title={t('Documents')}
        description={t('Policies, procedures, FAQs and training material analysed by OBKDS.')}
        actions={
          can('analyst') && (
            <>
              <Button variant="secondary" onClick={() => setPasteOpen(true)}>
                <ClipboardPaste className="h-4 w-4" /> {t('Paste text')}
              </Button>
              <Button onClick={() => setUploadOpen(true)}>
                <UploadCloud className="h-4 w-4" /> {t('Upload document')}
              </Button>
            </>
          )
        }
      />
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 md:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t('Search by title or content…')}
              className="h-10 w-full rounded-lg border-0 pl-9 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-500"
              aria-label={t('Search documents')}
            />
          </div>
          <div className="grid grid-cols-2 gap-3 md:w-96">
            <Select
              aria-label={t('Department filter')}
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                setPage(1);
              }}
              placeholder="All departments"
              options={toOptions(departments ?? [])}
            />
            <Select
              aria-label={t('Status filter')}
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              placeholder="All statuses"
              options={toOptions(['active', 'outdated', 'archived']).map((o) => ({ ...o, label: t(o.label[0]!.toUpperCase() + o.label.slice(1)) }))}
            />
          </div>
        </div>
        {isLoading && <Spinner />}
        {error && <ErrorState error={error} onRetry={() => void refetch()} />}
        {data && data.items.length === 0 && (
          <EmptyState
            icon={FileText}
            title={t('No documents found')}
            description={debounced || department || status ? t('Try changing the filters.') : t('Upload a document to get started.')}
            action={can('analyst') && !debounced && <Button onClick={() => setUploadOpen(true)}>{t('Upload document')}</Button>}
          />
        )}
        {data && data.items.length > 0 && (
          <>
            <Table>
              <THead>
                <tr>
                  <Th>{t('Title')}</Th>
                  <Th>{t('Department')}</Th>
                  <Th>{t('Version')}</Th>
                  <Th>{t('Effective')}</Th>
                  <Th>{t('Status')}</Th>
                  <Th>{t('Findings')}</Th>
                  <Th>{t('Risk')}</Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((d) => (
                  <Tr key={d.id}>
                    <Td>
                      <Link to={`/app/documents/${d.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                        {d.title}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {d.category} · {d.file_type.toUpperCase()} · {t('{count} words', { count: d.word_count.toLocaleString() })}
                        {!d.processed && <Badge tone="yellow" className="ml-2">{t('Not analysed')}</Badge>}
                      </p>
                    </Td>
                    <Td>{d.department}</Td>
                    <Td>v{d.version}</Td>
                    <Td className="whitespace-nowrap">{formatDate(d.effective_date)}</Td>
                    <Td>
                      <StatusBadge status={d.status} />
                    </Td>
                    <Td className="whitespace-nowrap text-xs">
                      <span className={cn(d.outdated_count > 0 ? 'font-semibold text-rose-600' : 'text-slate-400')}>{t('{count} outdated', { count: d.outdated_count })}</span>
                      <br />
                      <span className={cn(d.conflict_count > 0 ? 'font-semibold text-orange-600' : 'text-slate-400')}>{t('{count} conflicts', { count: d.conflict_count })}</span>
                    </Td>
                    <Td>
                      <SeverityBadge severity={d.risk_level} />
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
            <Pagination page={page} pageSize={pageSize} total={data.total} onChange={setPage} onPageSizeChange={setPageSize} />
          </>
        )}
      </Card>
      <UploadModal open={uploadOpen} onClose={() => setUploadOpen(false)} />
      <PasteTextModal open={pasteOpen} onClose={() => setPasteOpen(false)} />
    </div>
  );
}
