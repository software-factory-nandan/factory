// A workflow as React Flow nodes and edges, with a run's states when there is a run.
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import type { Status } from '../../lib/factory.ts';
import type { Step, Workflow } from '../../lib/workflow.ts';

export interface StepData extends Record<string, unknown> { step: Step; status?: Status; first: boolean; last: boolean }
export type StepNode = Node<StepData, 'step'>;

export function toFlow(wf: Workflow, states: Record<string, Status> = {}): { nodes: StepNode[]; edges: Edge[] } {
  return {
    nodes: wf.steps.map((step) => ({
      id: step.id, type: 'step', position: { x: step.x, y: step.y },
      data: { step, status: states[step.id], first: !wf.edges.some(([, to]) => to === step.id), last: !wf.edges.some(([from]) => from === step.id) },
    })),
    edges: wf.edges.map(([source, target]) => {
      // A line is taken once the step it leaves is done and the next has started. Steps without a state leave it plain.
      const into = states[target];
      const taken = states[source] === 'done' && into && !['pending', 'queued', 'skipped'].includes(into);
      return {
        id: `${source}>${target}`, source, target, type: 'track', animated: taken && into === 'running', data: { taken },
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
      };
    }),
  };
}
