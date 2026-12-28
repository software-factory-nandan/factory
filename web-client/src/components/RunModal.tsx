// Starts a workflow by hand: a field for each of its inputs, as its file names them.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { InlineNotification, Modal, SkeletonText, TextInput, VStack } from '@carbon/react';
import { startWorkflow, useAction, useRuns, useSettings, useWorkflow, type WorkflowInfo } from '../lib/github.ts';

export function RunModal({ open, workflow, onClose }: { open: boolean; workflow: WorkflowInfo; onClose: () => void }) {
  const inputs = useWorkflow(workflow.id);
  // The repository worked on last is the likely one.
  const [owner, repo] = useRuns().data?.[0]?.target.split('/') ?? [];
  const [typed, setTyped] = useState<Record<string, string>>({});
  const coins = useSettings().data?.settings.maxBobcoins;
  const navigate = useNavigate();
  const start = useAction(startWorkflow);
  const value = (name: string) => typed[name] ?? { owner, repo }[name] ?? '';
  const fields = inputs.data?.inputs ?? [];
  const ready = !!inputs.data && fields.every((f) => !f.required || value(f.name).trim());
  const submit = () => start.mutate([workflow.id, Object.fromEntries(fields.map((f) => [f.name, value(f.name).trim()]).filter(([, v]) => v))],
    { onSuccess: () => { onClose(); navigate('/runs'); } });
  return (
    <Modal open={open} modalLabel="Run workflow" modalHeading={workflow.name} primaryButtonText={start.isPending ? 'Starting' : 'Run'} secondaryButtonText="Cancel"
      primaryButtonDisabled={!ready || start.isPending} onRequestClose={onClose} onRequestSubmit={submit}>
      <VStack gap={6}>
        <p className="cds--type-body-01">Bob starts for real: he may spend {coins ? `up to ${coins}` : 'some'} Bobcoins, and write to the repository as this workflow allows.</p>
        {inputs.isPending && <SkeletonText paragraph lineCount={3} />}
        {fields.map((f, i) => (
          <TextInput key={f.name} id={`input-${f.name}`} labelText={f.required ? f.description : `${f.description} (optional)`} value={value(f.name)} autoComplete="off"
            data-modal-primary-focus={i === 0 || undefined} onChange={(e) => setTyped({ ...typed, [f.name]: e.target.value })} />
        ))}
        {(start.error ?? inputs.error) && <InlineNotification kind="error" title="Not started" subtitle={(start.error ?? inputs.error)!.message} lowContrast hideCloseButton />}
      </VStack>
    </Modal>
  );
}
