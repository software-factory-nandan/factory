// A workflow on the canvas, with a run's states if there is a run, and the clicked step in the side panel.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ReactFlowProvider, type NodeChange } from '@xyflow/react';
import { VStack } from '@carbon/react';
import type { Status as State } from '../lib/factory.ts';
import type { Step, Workflow } from '../lib/workflow.ts';
import { Canvas } from './canvas/Canvas.tsx';
import { toFlow, type StepNode } from './canvas/flow.ts';
import { KeyValues, SidePane, Snippet, Status } from './parts.tsx';

type Selection = [selected: string | undefined, select: (id: string | undefined) => void];

/** `form` shows a step in the side panel in another way than as text; the page that gives it holds the selection. */
export function Graph({ wf, states, selection, form, children }: {
  wf: Workflow; states?: Record<string, State>; selection?: Selection; form?: (step: Step) => ReactNode; children?: ReactNode;
}) {
  const own = useState<string>();
  const [selected, setSelected] = selection ?? (own as Selection);
  // Built once per change, and with only the selected step's node new on a selection, so React Flow re-renders just the
  // steps that changed.
  const key = JSON.stringify(states ?? {});
  const flow = useMemo(() => toFlow(wf, JSON.parse(key)), [wf, key]);
  const nodes = useMemo(() => flow.nodes.map((n) => (n.id === selected ? { ...n, selected: true } : n)), [flow, selected]);
  // A click, Enter and Escape all arrive as changes of what is selected.
  const onNodesChange = useCallback((changes: NodeChange<StepNode>[]) => {
    const picks = changes.filter((c) => c.type === 'select');
    if (picks.length) setSelected(picks.find((c) => c.selected)?.id);
  }, [setSelected]);
  const close = useCallback(() => setSelected(undefined), [setSelected]);
  const active = Object.entries(states ?? {}).find(([, s]) => s === 'running')?.[0];
  const step = wf.steps.find((s) => s.id === selected);
  return (
    <div className="run__graph">
      <ReactFlowProvider>
        <Canvas nodes={nodes} edges={flow.edges} follow={selected ? undefined : active} elementsSelectable onNodesChange={onNodesChange} onPaneClick={close} />
      </ReactFlowProvider>
      {children}
      {step && <SidePane open onClose={close} title={step.title} subtitle={step.type} agent={step.category === 'agent'}>{form?.(step) ?? <StepDetails step={step} state={states?.[step.id]} />}</SidePane>}
    </div>
  );
}

function StepDetails({ step, state }: { step: Step; state?: State }) {
  const code = step.category === 'agent' || step.category === 'logic';
  return (
    <VStack gap={5}>
      {state && <Status status={state} />}
      {step.text && (code ? <Snippet text={step.text} rows={24} /> : <p className="cds--type-body-compact-01">{step.text}</p>)}
      {step.lines && <ul className="plain-list">{step.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
      {!!step.details?.length && <KeyValues flush entries={step.details} />}
    </VStack>
  );
}
