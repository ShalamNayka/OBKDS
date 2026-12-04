import { describe, expect, it } from 'vitest';
import { highlightEdges, layoutGraph, neighbourIds } from './graphLayout';
import type { DependencyGraph } from '@/types';

const small: DependencyGraph = {
  nodes: [
    { id: 1, title: 'A', department: 'Finance', status: 'active', risk_level: 'low', outdated_count: 0 },
    { id: 2, title: 'B', department: 'HR', status: 'outdated', risk_level: 'high', outdated_count: 2 },
    { id: 3, title: 'C', department: 'Finance', status: 'active', risk_level: 'low', outdated_count: 0 },
  ],
  edges: [{ id: 10, source: 2, target: 1, relation_type: 'reuses_content', strength: 0.9 }],
};

/** 11 departments with 1-3 documents each, like the demo data. */
const wide: DependencyGraph = {
  nodes: Array.from({ length: 20 }, (_, i) => ({
    id: i + 1,
    title: `Doc ${i + 1}`,
    department: `Dept ${String.fromCharCode(65 + (i % 11))}`,
    status: 'active' as const,
    risk_level: 'low' as const,
    outdated_count: 0,
  })),
  edges: [],
};

const docs = (g: ReturnType<typeof layoutGraph>) => g.nodes.filter((n) => n.type === 'doc');
const bounds = (g: ReturnType<typeof layoutGraph>) => {
  const xs = g.nodes.map((n) => n.position.x);
  const ys = g.nodes.map((n) => n.position.y);
  return { w: Math.max(...xs) - Math.min(...xs) + 240, h: Math.max(...ys) - Math.min(...ys) + 92 };
};

describe('layoutGraph', () => {
  it('groups documents by department and maps edges', () => {
    const g = layoutGraph(small);
    const byId = Object.fromEntries(g.nodes.map((n) => [n.id, n]));
    expect(byId['1']!.position.x).toBe(byId['3']!.position.x); // same department, same column
    expect(byId['2']!.position.x).toBeGreaterThan(byId['1']!.position.x);
    expect(byId['3']!.position.y).toBeGreaterThan(byId['1']!.position.y);
    expect(g.edges[0]).toMatchObject({ source: '2', target: '1', label: 'reuses content', animated: true });
  });

  it('adds a non-selectable heading above each department block', () => {
    const g = layoutGraph(small);
    const heading = g.nodes.find((n) => n.id === 'dept:Finance')!;
    expect(heading).toMatchObject({ type: 'dept', selectable: false, draggable: false, data: { label: 'Finance', count: 2 } });
    expect(heading.position.y).toBeLessThan(g.nodes.find((n) => n.id === '1')!.position.y);
  });

  it('wraps departments into rows so the graph matches the canvas shape (no long thin strip)', () => {
    const landscape = bounds(layoutGraph(wide, { aspect: 2 }));
    const portrait = bounds(layoutGraph(wide, { aspect: 0.75 }));
    // old layout: 11 columns in one row (~3400 x 300). Now the shape follows the canvas.
    expect(landscape.w / landscape.h).toBeGreaterThan(1);
    expect(landscape.w / landscape.h).toBeLessThan(4);
    expect(portrait.w / portrait.h).toBeLessThan(landscape.w / landscape.h);
  });

  it('never overlaps document cards', () => {
    const nodes = docs(layoutGraph(wide, { aspect: 1.6 }));
    for (const a of nodes)
      for (const b of nodes)
        if (a !== b) {
          const apart = Math.abs(a.position.x - b.position.x) >= 240 || Math.abs(a.position.y - b.position.y) >= 92;
          expect(apart).toBe(true);
        }
  });
});

describe('selection highlighting', () => {
  const { edges } = layoutGraph({
    ...small,
    edges: [
      { id: 10, source: 2, target: 1, relation_type: 'reuses_content', strength: 0.9 },
      { id: 11, source: 3, target: 1, relation_type: 'references', strength: 0.5 },
    ],
  });

  it('keeps the selected document\'s edges strong with labels and fades the rest', () => {
    const out = highlightEdges(edges, '2');
    expect(out[0]).toMatchObject({ label: 'reuses content', style: expect.objectContaining({ opacity: 1 }) });
    expect(out[1]).toMatchObject({ label: undefined, style: expect.objectContaining({ opacity: 0.12 }) });
  });

  it('shows every edge (without labels) when nothing is selected', () => {
    expect(highlightEdges(edges, null).every((e) => e.label === undefined && e.style?.opacity === 1)).toBe(true);
  });

  it('finds the directly connected documents', () => {
    expect([...neighbourIds(edges, '1')!].sort()).toEqual(['1', '2', '3']);
    expect(neighbourIds(edges, null)).toBeNull();
  });
});
