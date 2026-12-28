// One workflow: its steps on the canvas, read from its file, and the change that waits for it, if any.
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Breadcrumb, BreadcrumbItem, Button, PageHeader } from '@carbon/react';
import { Edit, Play } from '@carbon/icons-react';
import { ChangeBar } from '../components/ChangeBar.tsx';
import { PageState } from '../components/ErrorPage.tsx';
import { Graph } from '../components/Graph.tsx';
import { Presence } from '../components/parts.tsx';
import { RunModal } from '../components/RunModal.tsx';
import { useChanges } from '../lib/changes.ts';
import { useMe, useWorkflow, useWorkflows } from '../lib/github.ts';

export function WorkflowPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const me = useMe().data;
  const change = useChanges().data?.find((c) => c.id === id);
  const file = useWorkflow(id);
  const workflows = useWorkflows();
  const info = workflows.data?.find((w) => w.id === id);
  const [running, setRunning] = useState(false);
  if (!file.data) return <PageState loading="Loading workflow" error={file.error} what="Workflow" back={{ text: 'Go to workflows', to: '/workflows' }} onRetry={() => file.refetch()} />;
  return (
    <div className="page page--fill">
      <PageHeader.Root>
        <PageHeader.BreadcrumbBar border={false}>
          <Breadcrumb noTrailingSlash>
            <BreadcrumbItem><Link to="/workflows">Workflows</Link></BreadcrumbItem>
            <BreadcrumbItem isCurrentPage>{id}</BreadcrumbItem>
          </Breadcrumb>
        </PageHeader.BreadcrumbBar>
        <PageHeader.Content title={info?.name ?? id!} pageActions={me?.canRun &&
          <PageHeader.ContentPageActions menuButtonLabel="Actions" actions={[
            { id: 'edit', onClick: () => navigate(`/workflows/${id}/edit`), menuItem: { label: 'Edit' }, body: <Button kind="tertiary" size="md" renderIcon={Edit}>Edit</Button> },
            { id: 'run', onClick: () => setRunning(true), menuItem: { label: 'Run' }, body: <Button size="md" renderIcon={Play} disabled={!info?.enabled}>Run</Button> },
          ]} />
        }>
          <PageHeader.ContentText>{file.data.description}</PageHeader.ContentText>
        </PageHeader.Content>
      </PageHeader.Root>
      <Graph wf={file.data}>{change && <div className="editor__notes"><ChangeBar change={change} /></div>}</Graph>
      <Presence value={running && info}>{(w, open) => <RunModal open={open} workflow={w} onClose={() => setRunning(false)} />}</Presence>
    </div>
  );
}
