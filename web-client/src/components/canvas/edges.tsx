// Edges: right-angle lines that never share a track, or two connections would read as one. A fan-out turns near its
// source, everything else near its target, and steps in one column are offset from each other.
import { useMemo } from 'react';
import { BaseEdge, getSmoothStepPath, useEdges, useStore, type EdgeProps } from '@xyflow/react';

const TRACK = 10; // between neighbouring tracks

interface Box { id: string; x: number; y: number; w: number }

function useTurns(): Map<string, number> {
  // Measured boxes live in React Flow's store. A string selector re-renders edges only when a box really changes.
  const json = useStore((s) => JSON.stringify([...s.nodeLookup.values()].map((n) => ({ id: n.id, x: n.internals.positionAbsolute.x, y: n.internals.positionAbsolute.y, w: n.measured.width ?? 0 }))));
  const edges = useEdges();
  return useMemo(() => {
    const boxes = JSON.parse(json) as Box[];
    const box = new Map(boxes.map((b) => [b.id, b]));
    // A step's place among the steps in its column, top to bottom.
    const rank = (b: Box) => boxes.filter((m) => m.x === b.x).sort((p, q) => p.y - q.y).findIndex((m) => m.id === b.id);
    return new Map(edges.flatMap((e): [string, number][] => {
      const a = box.get(e.source);
      const b = box.get(e.target);
      if (!a || !b) return [];
      const from = a.x + a.w;
      const fanOut = edges.filter((x) => x.source === e.source).length > 1;
      const want = fanOut ? from + 20 + rank(a) * TRACK : b.x - 20 - rank(a) * TRACK;
      return [[e.id, Math.min(b.x - 12, Math.max(from + 12, want))]];
    }));
  }, [json, edges]);
}

function TrackEdge(p: EdgeProps) {
  const [path] = getSmoothStepPath({ ...p, borderRadius: 10, offset: 16, centerX: useTurns().get(p.id) });
  const taken = p.data?.taken;
  const stroke = taken ? `var(--cds-${p.animated ? 'interactive' : 'support-success'})` : undefined;
  return <BaseEdge id={p.id} path={path} markerEnd={p.markerEnd} style={{ stroke, strokeWidth: taken ? 2 : undefined }} />;
}

export const edgeTypes = { track: TrackEdge };
