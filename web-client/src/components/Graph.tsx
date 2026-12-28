// A workflow on the canvas, with a run's states if there is a run, and the clicked step in the side panel.
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { VStack } from '@carbon/react';
import type { Status as State } from '../lib/factory.ts';
import type { Step, Workflow } from '../lib/workflow.ts';
import { Canvas } from './canvas/Canvas.tsx';
import { toFlow } from './canvas/flow.ts';
import { KeyValues, SidePane, Snippet, Status } from './parts.tsx';

export function Graph({ wf, states, children }: { wf: Workflow; states?: Record<string, State>; children?: ReactNode }) {
  const [selected, setSelected] = useState<string>();
  // Built once per change, and with only the selected step's node new on a selection, so React Flow re-renders just the
  // steps that changed.
  const key = JSON.stringify(states ?? {});
  const flow = useMemo(() => toFlow(wf, JSON.parse(key)), [wf, key]);
  const nodes = useMemo(() => flow.nodes.map((n) => (n.id === selected ? { ...n, selected: true } : n)), [flow, selected]);
  const onNodeClick = useCallback((_e: unknown, n: { id: string }) => setSelected(n.id), []);
  const close = useCallback(() => setSelected(undefined), []);
  const active = Object.entries(states ?? {}).find(([, s]) => s === 'running')?.[0];
  const step = wf.steps.find((s) => s.id === selected);
  return (
    <div className="run__graph">
      <ReactFlowProvider>
        <Canvas nodes={nodes} edges={flow.edges} follow={selected ? undefined : active} elementsSelectable onNodeClick={onNodeClick} onPaneClick={close} />
      </ReactFlowProvider>
      {children}
      {step && <SidePane open onClose={close} title={step.title} subtitle={step.type} agent={step.category === 'agent'}><StepDetails step={step} state={states?.[step.id]} /></SidePane>}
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
