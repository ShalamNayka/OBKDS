// Turns backend graph data into React Flow nodes/edges.
//
// Layout: documents are grouped by department ("blocks": a heading + the documents
// stacked under it). The blocks wrap into rows so the whole graph has roughly the same
// shape as the canvas it is shown in. A wide screen gets more blocks per row, a tall /
// narrow one fewer. This keeps the graph readable after "fit to screen" instead of
// shrinking one very long row of columns to a tiny strip.
import type { Edge, Node } from '@xyflow/react';
import { MarkerType } from '@xyflow/react';
import { SEVERITY_COLORS } from '@/lib/utils';
import type { DependencyGraph, GraphNode, RelationType } from '@/types';

export const RELATION_STYLE: Record<RelationType, { color: string; label: string; dashed: boolean }> = {
  references: { color: '#4f46e5', label: 'references', dashed: false },
  reuses_content: { color: '#e11d48', label: 'reuses content', dashed: false },
  similar_topic: { color: '#94a3b8', label: 'similar topic', dashed: true },
};

export type DocNodeData = GraphNode & { dimmed?: boolean } & Record<string, unknown>;
export type DeptNodeData = { label: string; count: number } & Record<string, unknown>;

/** Sizes in graph units (React Flow scales them when zooming). */
export const NODE_W = 240;
export const NODE_H = 92;
const GAP_X = 80; // between department blocks
const GAP_Y = 24; // between documents in a block
const HEADER_H = 40; // department heading above a block
const ROW_GAP = 56; // between rows of blocks

/** Picks how many department blocks go in one row so the graph matches `aspect` (width / height). */
function chooseBlocksPerRow(counts: number[], aspect: number): number {
  let best = 1;
  let bestScore = Infinity;
  for (let perRow = 1; perRow <= counts.length; perRow++) {
    const width = perRow * NODE_W + (perRow - 1) * GAP_X;
    let height = 0;
    for (let i = 0; i < counts.length; i += perRow) {
      const tallest = Math.max(...counts.slice(i, i + perRow));
      height += HEADER_H + tallest * NODE_H + (tallest - 1) * GAP_Y + (i > 0 ? ROW_GAP : 0);
    }
    const score = Math.abs(Math.log(width / height / aspect));
    if (score < bestScore - 1e-9) {
      best = perRow;
      bestScore = score;
    }
  }
  return best;
}

export function layoutGraph(
  graph: DependencyGraph,
  { aspect = 16 / 9 }: { aspect?: number } = {},
): { nodes: Node<DocNodeData | DeptNodeData>[]; edges: Edge[] } {
  const departments = Array.from(new Set(graph.nodes.map((n) => n.department))).sort();
  const docsByDept = departments.map((d) => graph.nodes.filter((n) => n.department === d));
  const perRow = chooseBlocksPerRow(
    docsByDept.map((docs) => docs.length),
    aspect > 0 && Number.isFinite(aspect) ? aspect : 16 / 9,
  );

  const nodes: Node<DocNodeData | DeptNodeData>[] = [];
  let rowTop = 0;
  for (let start = 0; start < departments.length; start += perRow) {
    const rowDepts = departments.slice(start, start + perRow);
    let tallest = 0;
    rowDepts.forEach((dept, col) => {
      const docs = docsByDept[start + col]!;
      tallest = Math.max(tallest, docs.length);
      const x = col * (NODE_W + GAP_X);
      nodes.push({
        id: `dept:${dept}`,
        type: 'dept',
        position: { x, y: rowTop },
        data: { label: dept, count: docs.length },
        draggable: false,
        selectable: false,
        focusable: false,
      });
      docs.forEach((n, row) => {
        nodes.push({
          id: String(n.id),
          type: 'doc',
          position: { x, y: rowTop + HEADER_H + row * (NODE_H + GAP_Y) },
          data: { ...n },
        });
      });
    });
    rowTop += HEADER_H + tallest * NODE_H + (tallest - 1) * GAP_Y + ROW_GAP;
  }

  const edges: Edge[] = graph.edges.map((e) => {
    const style = RELATION_STYLE[e.relation_type];
    return {
      id: String(e.id),
      source: String(e.source),
      target: String(e.target),
      label: style.label,
      animated: e.relation_type === 'reuses_content',
      style: { stroke: style.color, strokeWidth: 1.5 + e.strength * 2, strokeDasharray: style.dashed ? '6 4' : undefined },
      // CSS variables so labels follow light / dark mode
      labelStyle: { fontSize: 11, fontWeight: 500, fill: 'rgb(var(--slate-600))' },
      labelBgStyle: { fill: 'rgb(var(--surface))' },
      labelBgPadding: [4, 2] as [number, number],
      labelBgBorderRadius: 4,
      markerEnd: { type: MarkerType.ArrowClosed, color: style.color, width: 18, height: 18 },
    };
  });
  return { nodes, edges };
}

/**
 * Emphasises the selected document: its own edges stay strong and show their labels,
 * everything unrelated fades. With nothing selected, all edges show (labels hidden to
 * keep the picture clean; the legend explains the colours).
 */
export function highlightEdges(edges: Edge[], selectedId: string | null): Edge[] {
  return edges.map((e) => {
    const related = selectedId !== null && (e.source === selectedId || e.target === selectedId);
    const faded = selectedId !== null && !related;
    return {
      ...e,
      label: related ? e.label : undefined,
      animated: faded ? false : e.animated,
      style: { ...e.style, opacity: faded ? 0.12 : 1 },
    };
  });
}

/** Ids of the selected document and every document directly connected to it. */
export function neighbourIds(edges: Edge[], selectedId: string | null): Set<string> | null {
  if (selectedId === null) return null;
  const ids = new Set([selectedId]);
  for (const e of edges) {
    if (e.source === selectedId) ids.add(e.target);
    if (e.target === selectedId) ids.add(e.source);
  }
  return ids;
}

export const riskColor = (level: GraphNode['risk_level']) => SEVERITY_COLORS[level];
