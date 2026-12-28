// React Flow with the app's step cards: a workflow, a run and, as a still picture, the workflow cards.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Background, Panel, ReactFlow, useReactFlow, useStore, type ReactFlowProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { IconButton, useTheme } from '@carbon/react';
import { FitToScreen, ZoomIn, ZoomOut } from '@carbon/icons-react';
import { useReducedMotion } from '../../lib/hooks.ts';
import { edgeTypes } from './edges.tsx';
import type { StepNode } from './flow.ts';
import { StepCard } from './StepCard.tsx';

const nodeTypes = { step: StepCard };
const READABLE = 0.6; // the smallest zoom at which step names can be read

/**
 * The first view: the followed step if there is one, else the whole workflow if that is readable, else a readable zoom
 * from its start. A still picture always shows the whole workflow, and fits again when its box changes size. The steps
 * stay hidden until it is set (onPlaced), so they never show at React Flow's default view first.
 */
function FirstView({ whole, follow, onPlaced }: { whole: boolean; follow?: string; onPlaced: () => void }) {
  const rf = useReactFlow();
  // Ready once every step is measured (read from the store, which holds the measurements).
  const ready = useStore((s) => s.nodeLookup.size > 0 && [...s.nodeLookup.values()].every((n) => n.measured.width));
  const width = useStore((s) => s.width);
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    if (follow) { void rf.fitView({ nodes: [{ id: follow }], ...FOLLOW }).then(onPlaced); return; }
    void rf.fitView({ maxZoom: 1, minZoom: 0.05, padding: whole ? 0.08 : 0.1 }).then(async () => {
      const { y, zoom } = rf.getViewport();
      if (!whole && zoom < READABLE) {
        const b = rf.getNodesBounds(rf.getNodes().map((n) => n.id));
        const height = 2 * (y + b.y * zoom) + b.height * zoom; // the pane height fitView centred in
        await rf.setViewport({ x: 32 - b.x * READABLE, y: (height - b.height * READABLE) / 2 - b.y * READABLE, zoom: READABLE });
      }
      onPlaced();
    });
  }, [ready, rf, whole, follow, onPlaced]);
  useEffect(() => { if (whole && done.current) void rf.fitView({ maxZoom: 1, minZoom: 0.05, padding: 0.08 }); }, [whole, width, rf]);
  return null;
}

/** How the view frames a followed step. */
const FOLLOW = { minZoom: READABLE, maxZoom: 1, padding: 1.2 };

/**
 * Glides and zooms to step `id` whenever it changes after the first view (which starts on it); instantly with reduced
 * motion.
 */
function Follow({ id }: { id?: string }) {
  const rf = useReactFlow();
  const still = useReducedMotion();
  const last = useRef(id);
  const measured = useStore((s) => !!id && !!s.nodeLookup.get(id)?.measured.width);
  useEffect(() => {
    if (!id || !measured || id === last.current) return;
    last.current = id;
    void rf.fitView({ nodes: [{ id }], duration: still ? 0 : 400, ...FOLLOW });
  }, [id, measured, rf, still]);
  return null;
}

/** The zoom bar in the bottom-left corner: zoom out, the zoom as a percentage, zoom in, and fit the whole workflow. */
function Zoom() {
  const rf = useReactFlow();
  const still = useReducedMotion();
  const zoom = useStore((s) => s.transform[2]);
  const duration = still ? 0 : 200;
  return (
    <Panel position="bottom-left" className="canvas-zoom" aria-label="Zoom">
      <IconButton kind="ghost" size="sm" label="Zoom out" align="top" onClick={() => void rf.zoomOut({ duration })}><ZoomOut /></IconButton>
      <span className="canvas-zoom__value" aria-live="polite">{Math.round(zoom * 100)}%</span>
      <IconButton kind="ghost" size="sm" label="Zoom in" align="top" onClick={() => void rf.zoomIn({ duration })}><ZoomIn /></IconButton>
      <IconButton kind="ghost" size="sm" label="Fit the workflow" align="top" onClick={() => void rf.fitView({ duration, maxZoom: 1, padding: 0.1 })}><FitToScreen /></IconButton>
    </Panel>
  );
}

/** Nothing to click, drag or zoom. */
const STILL: ReactFlowProps<StepNode> = {
  nodesDraggable: false, nodesConnectable: false, elementsSelectable: false, nodesFocusable: false, edgesFocusable: false,
  panOnDrag: false, zoomOnScroll: false, zoomOnPinch: false, zoomOnDoubleClick: false, preventScrolling: false,
};

export function Canvas({ still = false, follow, ...props }: ReactFlowProps<StepNode> & { still?: boolean; follow?: string }) {
  const [placed, setPlaced] = useState(false);
  const onPlaced = useCallback(() => setPlaced(true), []);
  const { theme } = useTheme();
  const className = ['canvas', still && 'canvas--still', !placed && 'canvas--placing'].filter(Boolean).join(' ');
  return (
    <div className={className} aria-hidden={still || undefined}>
      <ReactFlow<StepNode> nodeTypes={nodeTypes} edgeTypes={edgeTypes} colorMode={theme === 'g100' ? 'dark' : 'light'}
        minZoom={still ? 0.05 : 0.2} proOptions={{ hideAttribution: true }} nodesDraggable={false} nodesConnectable={false} edgesFocusable={false} {...(still ? STILL : {})} {...props}>
        <FirstView whole={still} follow={still ? undefined : follow} onPlaced={onPlaced} />
        {!still && <Follow id={follow} />}
        <Background />
        {!still && <Zoom />}
      </ReactFlow>
    </div>
  );
}
