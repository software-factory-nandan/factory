// The workflows as cards: a picture of its steps, its name and what it does, its last run, whether it is on, and Run.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReactFlowProvider } from '@xyflow/react';
import { Button, InlineNotification, preview__Card, SkeletonPlaceholder, SkeletonText, Toggle } from '@carbon/react';
import { Cascade } from '@carbon-labs/react-cascade';
import { Add, Play } from '@carbon/icons-react';
import { ChangeBar } from '../components/ChangeBar.tsx';
import { Canvas } from '../components/canvas/Canvas.tsx';
import { toFlow } from '../components/canvas/flow.ts';
import { NewWorkflow } from '../components/editor/NewWorkflow.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { RequestError } from '../components/ErrorPage.tsx';
import { PageTitle } from '../components/Page.tsx';
import { Helper, Presence, Status, when } from '../components/parts.tsx';
import { RunModal } from '../components/RunModal.tsx';
import { useChanges } from '../lib/changes.ts';
import type { Run } from '../lib/factory.ts';
import { setEnabled, useAction, useMe, useRuns, useWorkflow, useWorkflows, type WorkflowInfo } from '../lib/github.ts';
import type { Workflow } from '../lib/workflow.ts';

const { Card } = preview__Card;

export function WorkflowsPage() {
  const workflows = useWorkflows();
  const runs = useRuns();
  const [running, setRunning] = useState<WorkflowInfo>();
  const [adding, setAdding] = useState(false);
  const toggle = useAction(setEnabled);
  const canEdit = useMe().data?.canRun;
  const changes = useChanges().data ?? [];
  if (workflows.error) return <RequestError error={workflows.error} what="Workflows" back={{ text: 'Go to the overview', to: '/' }} onRetry={() => workflows.refetch()} />;
  return (
    <div className="page">
      <PageTitle title="Workflows" text="Each workflow is one Markdown file. Something happens on a repository, Bob works, and GitHub publishes the result."
        actions={canEdit && <div className="editor__actions"><Button size="md" renderIcon={Add} onClick={() => setAdding(true)}>New workflow</Button></div>} />
      <div className="page-body">
        {toggle.error && <InlineNotification kind="error" title="Not changed" subtitle={toggle.error.message} lowContrast hideCloseButton />}
        {changes.map((c) => <ChangeBar key={c.id} change={c} named />)}
        {workflows.data?.length === 0 ? (
          <div className="empty-wrap"><EmptyState kind="no-data" title="No workflows yet" subtitle="Start with New workflow." /></div>
        ) : (
          <Cascade className="card-grid">
            {workflows.isPending && [0, 1, 2].map((i) => (
              <Card key={i} aria-busy="true" className="card-skeleton">
                <Card.Header headerMedia={<SkeletonPlaceholder className="card-skeleton__toggle" />}>
                  <div className="card-skeleton__title"><SkeletonText width="30%" /><SkeletonText width="55%" /><SkeletonText /><SkeletonText width="70%" /></div>
                </Card.Header>
                <Card.Body><SkeletonText width="40%" /></Card.Body>
              </Card>
            ))}
            {workflows.data?.map((w) => (
              <WorkflowCard key={w.id} workflow={w} last={runs.data?.find((r) => r.workflowId === w.id)} busy={toggle.isPending}
                onToggle={(on) => toggle.mutate([w, on])} onRun={() => setRunning(w)} />
            ))}
          </Cascade>
        )}
      </div>
      <Presence value={adding}>{(_, open) => <NewWorkflow open={open} taken={[...(workflows.data ?? []), ...changes].map((w) => w.id)} onClose={() => setAdding(false)} />}</Presence>
      <Presence value={running}>{(w, open) => <RunModal open={open} workflow={w} onClose={() => setRunning(undefined)} />}</Presence>
    </div>
  );
}

function WorkflowCard({ workflow: w, last, busy, onToggle, onRun }: { workflow: WorkflowInfo; last?: Run; busy: boolean; onToggle: (on: boolean) => void; onRun: () => void }) {
  const canRun = useMe().data?.canRun;
  const file = useWorkflow(w.id);
  return (
    <Card>
      <Card.Header headerMedia={
        <Toggle id={`on-${w.id}`} size="sm" aria-label={w.name} labelText={w.enabled ? 'On' : 'Off'} hideLabel toggled={w.enabled} disabled={busy || !canRun} onToggle={onToggle} />
      }>
        <Card.Title label={w.id} description={file.data?.description ?? file.error?.message ?? ' '} descriptionTruncate={2}>
          <Link to={`/workflows/${w.id}`} className="card-title-link">{w.name}</Link>
        </Card.Title>
      </Card.Header>
      <Card.Body>
        <div className="card-picture">{file.data && <Picture wf={file.data} />}</div>
        {last ? (
          <div className="card-meta">
            <Status status={last.status} />
            <Link to={`/runs/${last.id}`} className="cds--link secondary">{when(last.createdAt)}</Link>
          </div>
        ) : <Helper>Not run yet</Helper>}
      </Card.Body>
      {canRun !== false && (
        <Card.Footer>
          <Card.Action><Button kind="ghost" size="lg" renderIcon={Play} disabled={!canRun || !w.enabled} onClick={onRun}>Run</Button></Card.Action>
        </Card.Footer>
      )}
    </Card>
  );
}

/** A still picture of a workflow's steps. */
function Picture({ wf }: { wf: Workflow }) {
  const flow = useMemo(() => toFlow(wf), [wf]);
  return <ReactFlowProvider><Canvas still nodes={flow.nodes} edges={flow.edges} /></ReactFlowProvider>;
}
