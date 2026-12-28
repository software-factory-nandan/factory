// One workflow: its steps on the canvas, read from its file. Changing it means changing the file, on GitHub.
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Breadcrumb, BreadcrumbItem, Button, PageHeader } from '@carbon/react';
import { Edit, Play } from '@carbon/icons-react';
import { PageState } from '../components/ErrorPage.tsx';
import { Graph } from '../components/Graph.tsx';
import { Presence } from '../components/parts.tsx';
import { RunModal } from '../components/RunModal.tsx';
import { editUrl, useMe, useWorkflow, useWorkflows } from '../lib/github.ts';

export function WorkflowPage() {
  const { id } = useParams();
  const me = useMe().data;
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
        <PageHeader.Content title={info?.name ?? id!} pageActions={
          <PageHeader.ContentPageActions menuButtonLabel="Actions" actions={[
            { id: 'edit', menuItem: { label: 'Edit on GitHub', onClick: () => window.open(editUrl(id!), '_blank', 'noreferrer') },
              body: <Button kind="tertiary" size="md" renderIcon={Edit} href={editUrl(id!)} target="_blank" rel="noreferrer">Edit on GitHub</Button> },
            ...(!me?.canRun ? [] : [{ id: 'run', onClick: () => setRunning(true), menuItem: { label: 'Run' }, body: <Button size="md" renderIcon={Play} disabled={!info?.enabled}>Run</Button> }]),
          ]} />
        }>
          <PageHeader.ContentText>{file.data.description}</PageHeader.ContentText>
        </PageHeader.Content>
      </PageHeader.Root>
      <Graph wf={file.data} />
      <Presence value={running && info}>{(w, open) => <RunModal open={open} workflow={w} onClose={() => setRunning(false)} />}</Presence>
    </div>
  );
}
