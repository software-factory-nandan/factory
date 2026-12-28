// The form of a step in the editor's side panel. Each change is made in the workflow's text at once.
import { useState } from 'react';
import { Button, Form, IconButton, NumberInput, TextArea, TextInput, VStack } from '@carbon/react';
import { TrashCan } from '@carbon/icons-react';
import {
  dropKey, dropSubagent, MAX_MINUTES, MAX_OUTPUTS, NAME, NAME_RULE, OUTPUTS, setImport, setKey, setPrompt, setSubagent,
} from '../../lib/edit.ts';
import { readBody, readFile, subagent } from '../../lib/file.ts';
import type { Step } from '../../lib/workflow.ts';
import { Helper, KeyValues } from '../parts.tsx';

interface Props {
  step: Step;
  source: string;
  onChange: (source: string) => void;
  /** Takes the step off the canvas: closes its panel too. */
  onRemove: (source: string) => void;
  /** The file in shared/mcp/ that has this step's server. */
  serverFile?: string;
  githubUrl: string;
}

export function StepForm({ step, source, onChange, onRemove, serverFile, githubUrl }: Props) {
  const { front, body } = readFile(source);
  const { prompt, blocks } = readBody(body);
  const index = /^agent-(\d+)$/.exec(step.id)?.[1];
  const form = () => {
    if (step.id === 'start') return (
      <>
        <Text id="title" label="Name" value={String(front.name ?? '')} help="Bob's workflows start with “Bob:”, so GitHub lists them together." onChange={(v) => onChange(setKey(source, ['name'], v))} />
        <Text id="about" label="What it does" rows={3} value={String(front.description ?? '')} onChange={(v) => onChange(setKey(source, ['description'], v))} />
        <KeyValues flush entries={step.details ?? []} />
        <Helper>These are asked when it starts. Change them, and the rest of the file, <a className="cds--link cds--link--sm" href={githubUrl} target="_blank" rel="noreferrer">on GitHub</a>.</Helper>
      </>
    );
    if (step.id === 'agent') return (
      <>
        <NumberInput id="minutes" label="Time limit in minutes" min={1} max={MAX_MINUTES} step={5} disableWheel value={front['timeout-minutes'] ?? ''}
          invalidText={`A whole number from 1 to ${MAX_MINUTES}.`} onChange={(_e, { value }) => { if (value !== '') onChange(setKey(source, ['timeout-minutes'], Number(value))); }} />
        <Text id="prompt" label="Instructions" rows={22} value={prompt} onChange={(v) => onChange(setPrompt(source, v))} />
      </>
    );
    if (index !== undefined) {
      const i = Number(index);
      const s = subagent(blocks[i]);
      const change = (part: Partial<typeof s>) => onChange(setSubagent(source, i, { ...s, ...part }));
      return (
        <>
          <Text id="name" label="Name" value={s.name} valid={(v) => NAME.test(v)} rule={NAME_RULE} help="Bob starts it when his instructions name it." onChange={(name) => change({ name })} />
          <Text id="about" label="What it does" rows={2} value={s.about} onChange={(about) => change({ about })} />
          <Text id="text" label="Instructions" rows={14} value={s.text} onChange={(text) => change({ text })} />
          <Remove label="Remove subagent" onClick={() => onRemove(dropSubagent(source, i))} />
        </>
      );
    }
    if (serverFile) return (
      <>
        <KeyValues flush entries={step.details ?? []} />
        <Helper>Its file, {serverFile}, serves every workflow that uses it.</Helper>
        <Remove label="Remove from this workflow" onClick={() => onRemove(setImport(source, serverFile, false))} />
      </>
    );
    // Publish
    const outputs = Object.entries((front['safe-outputs'] ?? {}) as Record<string, any>).filter(([, o]) => o?.['target-repo']);
    return (
      <>
        <Helper>What Bob may ask for in one run, at most this often. Approving and merging are for people.</Helper>
        {outputs.map(([key, o]) => {
          const known = OUTPUTS.find((x) => x.key === key);
          return (
            <div key={key} className="output-row">
              <NumberInput id={`max-${key}`} label={known?.label ?? key} min={1} max={MAX_OUTPUTS} disableWheel value={o.max ?? known?.max ?? 1} invalidText={`From 1 to ${MAX_OUTPUTS}.`}
                onChange={(_e, { value }) => { if (value !== '') onChange(setKey(source, ['safe-outputs', key, 'max'], Number(value))); }} />
              <IconButton kind="ghost" size="lg" align="left" label={`Remove: ${known?.label ?? key}`} onClick={() => onChange(dropKey(source, ['safe-outputs', key]))}><TrashCan /></IconButton>
            </div>
          );
        })}
      </>
    );
  };
  return <Form className="editor__form" aria-label={step.title} onSubmit={(e) => e.preventDefault()}><VStack gap={6}>{form()}</VStack></Form>;
}

const Remove = ({ label, onClick }: { label: string; onClick: () => void }) => <div><Button kind="danger--ghost" size="md" renderIcon={TrashCan} onClick={onClick}>{label}</Button></div>;

/** A field that shows what is typed: the file gets it tidied, and only while it is valid. */
function Text({ id, label, rows, value, valid = () => true, rule, help, onChange }: {
  id: string; label: string; rows?: number; value: string; valid?: (v: string) => boolean; rule?: string; help?: string; onChange: (value: string) => void;
}) {
  const [typed, setTyped] = useState(value);
  const field = {
    id: `step-${id}`, labelText: label, value: typed, invalid: !valid(typed), invalidText: rule, helperText: help,
    onChange: (e: { target: { value: string } }) => { setTyped(e.target.value); if (valid(e.target.value)) onChange(e.target.value); },
  };
  return rows ? <TextArea {...field} rows={rows} /> : <TextInput {...field} autoComplete="off" />;
}
