import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Background,
  Handle,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ChevronLeft, ChevronRight, Maximize, MousePointerClick, Network, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { api } from '@/api';
import { useTheme } from '@/context/ThemeContext';
import { Card, EmptyState, ErrorState, PageHeader, SeverityBadge, Spinner, StatusBadge } from '@/components/ui';
import { useT } from '@/i18n/I18nContext';
import { cn, titleCase } from '@/lib/utils';
import type { RelationType } from '@/types';
import {
  highlightEdges,
  layoutGraph,
  neighbourIds,
  NODE_W,
  RELATION_STYLE,
  riskColor,
  type DeptNodeData,
  type DocNodeData,
} from './graphLayout';

/** Document card coloured by risk; outdated docs get a red ring. Faded when not related to the selection. */
function DocNode({ data, selected }: NodeProps<Node<DocNodeData>>) {
  const t = useT();
  return (
    <div
      className={cn(
        'rounded-xl border bg-white px-3.5 py-3 shadow-sm transition-opacity',
        data.status === 'outdated' || data.outdated_count > 0 ? 'border-rose-300 ring-2 ring-rose-100' : 'border-slate-200',
        selected && 'shadow-md ring-2 ring-brand-500',
        data.dimmed && 'opacity-30',
      )}
      style={{ width: NODE_W, borderLeft: `6px solid ${riskColor(data.risk_level)}` }}
      title={data.title}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-slate-400" />
      <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">{data.title}</p>
      <p className="mt-1 text-xs text-slate-500">{data.department}</p>
      {data.outdated_count > 0 && (
        <p className="mt-1 text-xs font-semibold text-rose-600">{t('{count} outdated statement(s)', { count: data.outdated_count })}</p>
      )}
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-slate-400" />
    </div>
  );
}

/** Department heading above each block of documents (not selectable). */
function DeptNode({ data }: NodeProps<Node<DeptNodeData>>) {
  const t = useT();
  return (
    <div className="flex items-baseline gap-2 px-1" style={{ width: NODE_W }}>
      <span className="truncate text-xs font-bold uppercase tracking-wider text-slate-500">{data.label}</span>
      <span className="shrink-0 text-[11px] text-slate-400">{t('{count} docs', { count: data.count })}</span>
    </div>
  );
}

const nodeTypes = { doc: DocNode, dept: DeptNode };
const FIT = { padding: 0.08, maxZoom: 1.25, duration: 250 } as const;

/** Zoom in / out / fit / reset. Lives in a React Flow <Panel>, so it stays pinned to the canvas corner. */
function GraphToolbar({ onReset }: { onReset: () => void }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const t = useT();
  const buttons = [
    { label: t('Zoom in'), icon: ZoomIn, onClick: () => void zoomIn({ duration: 150 }) },
    { label: t('Zoom out'), icon: ZoomOut, onClick: () => void zoomOut({ duration: 150 }) },
    { label: t('Fit to screen'), icon: Maximize, onClick: () => void fitView(FIT) },
    { label: t('Reset view'), icon: RotateCcw, onClick: onReset },
  ];
  return (
    <Panel position="top-right">
      <div role="toolbar" aria-label={t('Graph controls')} className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        {buttons.map(({ label, icon: Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={onClick}
            title={label}
            aria-label={label}
            className="flex h-9 w-9 items-center justify-center border-b border-slate-100 text-slate-600 last:border-b-0 hover:bg-slate-50 hover:text-slate-900"
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
    </Panel>
  );
}

/** Re-fits the graph whenever the layout or the canvas size changes. */
function AutoFit({ trigger }: { trigger: string }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const id = requestAnimationFrame(() => void fitView(FIT));
    return () => cancelAnimationFrame(id);
  }, [trigger, fitView]);
  return null;
}

/** Tracks an element's size (for responsive layout + re-fitting). */
function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let frame = 0;
    const observer = new ResizeObserver(([entry]) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const { width, height } = entry!.contentRect;
        setSize((s) => (Math.abs(s.width - width) < 4 && Math.abs(s.height - height) < 4 ? s : { width, height }));
      });
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  return [ref, size] as const;
}

function DependencyGraphCanvas({
  graph,
  selected,
  onSelect,
}: {
  graph: NonNullable<Awaited<ReturnType<typeof api.dependencies.graph>>>;
  selected: number | null;
  onSelect: (id: number | null) => void;
}) {
  const { theme } = useTheme();
  const t = useT();
  const { fitView } = useReactFlow();
  const [canvasRef, size] = useElementSize<HTMLDivElement>();

  // Snap the canvas shape to a few steps so small resizes don't reshuffle the graph.
  const aspect = size.width && size.height ? Math.round((size.width / size.height) * 4) / 4 : 16 / 9;
  const layout = useMemo(() => layoutGraph(graph, { aspect }), [graph, aspect]);
  const [nodes, setNodes, onNodesChange] = useNodesState(layout.nodes);
  useEffect(() => setNodes(layout.nodes), [layout, setNodes]);

  const selectedId = selected === null ? null : String(selected);
  const near = useMemo(() => neighbourIds(layout.edges, selectedId), [layout.edges, selectedId]);
  const displayNodes = useMemo(
    () =>
      nodes.map((n) =>
        n.type === 'doc' ? { ...n, selected: n.id === selectedId, data: { ...n.data, dimmed: near !== null && !near.has(n.id) } } : n,
      ),
    [nodes, near, selectedId],
  );
  const edges = useMemo(
    // relation labels (e.g. "reuses content") are fixed names, translated for display
    () => highlightEdges(layout.edges, selectedId).map((e) => ({ ...e, label: typeof e.label === 'string' ? t(e.label) : e.label })),
    [layout.edges, selectedId, t],
  );

  const resetView = useCallback(() => {
    setNodes(layout.nodes); // undo any dragged nodes
    onSelect(null);
    requestAnimationFrame(() => void fitView(FIT));
  }, [layout.nodes, setNodes, onSelect, fitView]);

  return (
    <div ref={canvasRef} className="h-full w-full">
      <ReactFlow
        nodes={displayNodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_, node) => node.type === 'doc' && onSelect(Number(node.id))}
        onPaneClick={() => onSelect(null)}
        fitView
        fitViewOptions={FIT}
        minZoom={0.1}
        maxZoom={2.5}
        zoomOnScroll
        panOnDrag
        proOptions={{ hideAttribution: true }}
        colorMode={theme}
      >
        <Background gap={24} color={theme === 'dark' ? '#1e293b' : '#e2e8f0'} />
        <GraphToolbar onReset={resetView} />
        <MiniMap
          pannable
          zoomable
          className="!hidden md:!block"
          style={{ width: 150, height: 100 }}
          nodeColor={(n) => (n.type === 'doc' ? riskColor((n.data as DocNodeData).risk_level) : 'transparent')}
          nodeStrokeWidth={0}
        />
        <AutoFit trigger={`${graph.nodes.length}:${aspect}:${Math.round(size.width / 40)}:${Math.round(size.height / 40)}`} />
      </ReactFlow>
    </div>
  );
}

function ImpactPanel({ docId, onClose }: { docId: number; onClose: () => void }) {
  const { data: graph } = useQuery({ queryKey: ['dependency-graph'], queryFn: api.dependencies.graph });
  const node = graph?.nodes.find((n) => n.id === docId);
  const { data, isLoading, error } = useQuery({ queryKey: ['impact', docId], queryFn: () => api.dependencies.impact(docId) });
  const t = useT();
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase text-slate-400">{t('Impact analysis')}</p>
          <Link to={`/app/documents/${docId}`} className="mt-1 block font-semibold text-slate-900 hover:text-brand-700">
            {node?.title ?? t('Document #{id}', { id: docId })}
          </Link>
          {node && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={node.status} />
              <SeverityBadge severity={node.risk_level} />
              <span className="text-xs text-slate-500">{node.department}</span>
            </div>
          )}
        </div>
        <button onClick={onClose} aria-label={t('Close panel')} className="shrink-0 text-slate-400 hover:text-slate-600">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {isLoading && <Spinner />}
        {error && <ErrorState error={error} />}
        {data && data.affected.length === 0 && <p className="text-sm text-slate-500">{t('No other documents depend on this one.')}</p>}
        {data && data.affected.length > 0 && (
          <>
            <p className="mb-3 text-sm text-slate-600">
              {t('If this document changes,')} <b>{data.affected.length}</b> {t('document(s) may be affected:')}
            </p>
            <ul className="space-y-2">
              {data.affected.map((a) => (
                <li key={a.id} className="rounded-lg border border-slate-200 p-3">
                  <Link to={`/app/documents/${a.id}`} className="text-sm font-medium text-slate-900 hover:text-brand-700">
                    {a.title}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                    <span>{a.department}</span>·
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-0.5 w-3" style={{ background: RELATION_STYLE[a.relation_type as RelationType]?.color }} />
                      {t(titleCase(a.relation_type))}
                    </span>
                    ·<span>{a.depth === 1 ? t('direct') : t('{depth} hops away', { depth: a.depth })}</span>
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

const PANEL_KEY = 'obkds-dependency-panel';
const PANEL_MIN = 280;
const PANEL_MAX = 560;

function readPanel(): { open: boolean; width: number } {
  try {
    const saved = JSON.parse(localStorage.getItem(PANEL_KEY) ?? 'null') as { open?: boolean; width?: number } | null;
    return { open: saved?.open ?? true, width: Math.min(PANEL_MAX, Math.max(PANEL_MIN, saved?.width ?? 340)) };
  } catch {
    return { open: true, width: 340 };
  }
}

/** Right-hand details panel: collapsible, and resizable by dragging its left edge (desktop). */
function DetailsPanel({
  selected,
  onClose,
  open,
  width,
  onOpenChange,
  onWidthChange,
}: {
  selected: number | null;
  onClose: () => void;
  open: boolean;
  width: number;
  onOpenChange: (open: boolean) => void;
  onWidthChange: (width: number) => void;
}) {
  const t = useT();
  const startDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    const move = (ev: PointerEvent) => onWidthChange(Math.min(PANEL_MAX, Math.max(PANEL_MIN, startWidth - (ev.clientX - startX))));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  if (!open) {
    return (
      <Card className="hidden shrink-0 lg:flex lg:h-full lg:w-11 lg:flex-col lg:items-center lg:py-3">
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          title={t('Show details panel')}
          aria-label={t('Show details panel')}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </Card>
    );
  }

  return (
    <Card className="relative flex w-full shrink-0 flex-col lg:h-full lg:w-[var(--panel-w)]" style={{ ['--panel-w' as string]: `${width}px` }}>
      {/* drag handle (desktop) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t('Resize details panel')}
        onPointerDown={startDrag}
        className="absolute -left-2 top-0 hidden h-full w-3 cursor-col-resize lg:block"
      >
        <span className="mx-auto block h-full w-0.5 rounded bg-transparent transition-colors hover:bg-brand-400" />
      </div>
      <button
        type="button"
        onClick={() => onOpenChange(false)}
        title={t('Hide details panel')}
        aria-label={t('Hide details panel')}
        className="absolute -left-3 top-4 z-10 hidden h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-sm hover:text-slate-900 lg:flex"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
      {selected !== null ? (
        <ImpactPanel docId={selected} onClose={onClose} />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <MousePointerClick className="h-8 w-8 text-slate-300" aria-hidden />
          <p className="max-w-[16rem] text-sm text-slate-500">{t('Click a document in the graph to see which other documents would be affected if it changes.')}</p>
        </div>
      )}
    </Card>
  );
}

export default function DependenciesPage() {
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['dependency-graph'], queryFn: api.dependencies.graph });
  const t = useT();
  const [selected, setSelected] = useState<number | null>(null);
  const [panel, setPanel] = useState(readPanel);
  const updatePanel = (next: Partial<typeof panel>) =>
    setPanel((p) => {
      const merged = { ...p, ...next };
      try {
        localStorage.setItem(PANEL_KEY, JSON.stringify(merged));
      } catch {
        /* ignore */
      }
      return merged;
    });
  const select = useCallback((id: number | null) => {
    setSelected(id);
    if (id !== null) setPanel((p) => (p.open ? p : { ...p, open: true })); // show details for the clicked document
  }, []);

  return (
    <div>
      <PageHeader title={t('Dependency Mapping')} description={t('How documents reference and reuse each other — so you can see where outdated knowledge spreads.')} />
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
        {Object.entries(RELATION_STYLE).map(([key, s]) => (
          <span key={key} className="flex items-center gap-2">
            <span className="inline-block h-0.5 w-6" style={{ background: s.dashed ? undefined : s.color, borderTop: s.dashed ? `2px dashed ${s.color}` : undefined }} />
            {t(titleCase(s.label))}
          </span>
        ))}
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded border-2 border-rose-300" /> {t('Contains outdated content')}
        </span>
        <span className="ml-auto hidden text-slate-400 md:inline">{t('Scroll to zoom · drag to move · click a document for details')}</span>
      </div>
      {isLoading && <Spinner />}
      {error && <ErrorState error={error} onRetry={() => void refetch()} />}
      {data && data.nodes.length === 0 && (
        <Card>
          <EmptyState icon={Network} title={t('No dependencies yet')} description={t('Upload several related documents and run the analysis to build the dependency graph.')} />
        </Card>
      )}
      {data && data.nodes.length > 0 && (
        // Height follows the window (header, title and legend subtracted), never a fixed pixel size.
        <div className="flex flex-col gap-4 lg:h-[calc(100vh-15.5rem)] lg:min-h-[460px] lg:flex-row">
          <Card className="h-[65vh] min-h-[380px] min-w-0 flex-1 overflow-hidden lg:h-full">
            <ReactFlowProvider>
              <DependencyGraphCanvas graph={data} selected={selected} onSelect={select} />
            </ReactFlowProvider>
          </Card>
          <DetailsPanel
            selected={selected}
            onClose={() => setSelected(null)}
            open={panel.open}
            width={panel.width}
            onOpenChange={(open) => updatePanel({ open })}
            onWidthChange={(width) => updatePanel({ width })}
          />
        </div>
      )}
    </div>
  );
}
