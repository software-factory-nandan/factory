// A step on the canvas: a card tinted with its category colour, an icon chip, its name and what it is. Lines enter on the
// left of the name row and leave on its right, so a chain of steps connects in straight lines.
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Bot, DataBase, Notebook, Play, Security, Send } from '@carbon/icons-react';
import type { ComponentType } from 'react';
import { AgentLabel, Status } from '../parts.tsx';
import type { StepNode } from './flow.ts';

const ICONS: [string, ComponentType<{ size?: number }>][] = [
  ['start', Play], ['memory', Notebook], ['learn', Notebook], ['mcp-', DataBase], ['check-', Security], ['publish', Send], ['agent', Bot],
];

export function StepCard({ id, data: { step, status, first, last }, selected }: NodeProps<StepNode>) {
  const Icon = ICONS.find(([prefix]) => id.startsWith(prefix))![1];
  const className = ['step', `step--${step.category}`, status && `step--${status}`, selected && 'step--selected'].filter(Boolean).join(' ');
  return (
    <div className={className}>
      {step.category === 'agent' && <span className="step__ai"><AgentLabel /></span>}
      <div className="step__head">
        {!first && <Handle type="target" position={Position.Left} isConnectable={false} />}
        <span className="step__icon"><Icon size={16} /></span>
        <span className="step__text">
          <span className="step__title" title={step.title}>{step.title}</span>
          <span className="step__type" title={step.type}>{step.type}</span>
        </span>
        {!last && <Handle type="source" position={Position.Right} isConnectable={false} />}
      </div>
      {status && status !== 'pending' && <div className="step__status"><Status status={status} /></div>}
      {step.lines && <ul className="step__lines">{step.lines.map((l) => <li key={l}>{l}</li>)}</ul>}
    </div>
  );
}
