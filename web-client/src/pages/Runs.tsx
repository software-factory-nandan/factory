// The runs table, filtered by status (`?status=`, set by the Overview's cards) and workflow, its search filled by
// `?search=` (the Overview's Runs per day sets a day).
import { Link, useSearchParams } from 'react-router-dom';
import { Dropdown } from '@carbon/react';
import type { Status as State } from '../lib/factory.ts';
import { useRuns } from '../lib/github.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { ListTable } from '../components/ListTable.tsx';
import { PageTitle } from '../components/Page.tsx';
import { ErrorPage, statusOf } from '../components/ErrorPage.tsx';
import { localDay, Status, when } from '../components/parts.tsx';

const COLUMNS = [
  { key: 'title', header: 'Works on' }, { key: 'workflowName', header: 'Workflow', width: '13rem' },
  { key: 'status', header: 'Status', width: '9rem' }, { key: 'started', header: 'Started', width: '10rem' },
];

const FILTERS: [string, string, State[] | undefined][] = [
  ['all', 'All statuses', undefined], ['live', 'Live', ['running', 'queued']],
  ['succeeded', 'Succeeded', ['done']], ['failed', 'Failed', ['failed']], ['cancelled', 'Cancelled', ['cancelled']],
];
const ALL = 'All workflows';
/** A start time as search and sorting use it: local, `2026-12-02 14:05`, so a day's date finds that day's runs. */
const started = (t: number) => `${localDay(t)} ${new Date(t).toTimeString().slice(0, 5)}`;

export function RunsPage() {
  const runs = useRuns();
  const [params, setParams] = useSearchParams();
  const filter = Math.max(0, FILTERS.findIndex(([key]) => key === params.get('status')));
  const workflow = params.get('workflow') ?? ALL;
  const set = (key: string, value: string | undefined) => setParams((p) => { if (value) p.set(key, value); else p.delete(key); return p; }, { replace: true });
  const statuses = FILTERS[filter][2];
  const workflows = [ALL, ...new Set((runs.data ?? []).map((r) => r.workflowName))];
  // Plain values search and sort: the start time is a local date and time. Cells show them richer.
  const rows = runs.data
    ?.filter((r) => (!statuses || statuses.includes(r.status)) && (workflow === ALL || r.workflowName === workflow))
    .map((r) => ({ ...r, started: started(r.createdAt) }));
  const refused = statusOf(runs.error);
  if (refused) return <ErrorPage status={refused} detail={runs.error?.message} onRetry={() => runs.refetch()} back={[{ text: 'Go to the overview', to: '/' }]} />;
  return (
    <div className="page page--fit">
      <PageTitle title="Runs" text="The latest 100 runs of the workflows, newest first." />
      <div className="page-body">
        {runs.error ? (
          <div className="empty-wrap">
            <EmptyState kind="error" title="Could not load runs" subtitle={runs.error.message} action={{ text: 'Try again', onClick: () => runs.refetch() }} />
          </div>
        ) : (
          <ListTable columns={COLUMNS} rows={rows} noMatch="No runs match" search={params.get('search') ?? undefined}
            toolbar={
              <>
                <Dropdown id="runs-status" titleText="Status" hideLabel label={FILTERS[0][1]} size="md" className="toolbar__end toolbar__status"
                  items={FILTERS} itemToString={(f) => f?.[1] ?? ''} selectedItem={FILTERS[filter]}
                  onChange={({ selectedItem }) => set('status', selectedItem && selectedItem !== FILTERS[0] ? selectedItem[0] : undefined)} />
                <Dropdown id="runs-workflow" titleText="Workflow" hideLabel label={ALL} size="md"
                  items={workflows} selectedItem={workflow} onChange={({ selectedItem }) => set('workflow', selectedItem === ALL ? undefined : selectedItem ?? undefined)} />
              </>
            }
            empty={runs.data?.length
              ? <EmptyState kind="not-found" title="No runs match" subtitle="Show all runs, or pick another workflow."
                  action={{ text: 'Show all runs', onClick: () => setParams({}, { replace: true }) }} />
              : <EmptyState kind="no-data" title="Start your first run" subtitle="A run starts when something happens on a repository, or when you run a workflow yourself."
                  action={{ text: 'Go to workflows', to: '/workflows' }} />}
            cell={(r, key) => {
              if (key === 'title') return <Link to={`/runs/${r.id}`} className="cds--link">{r.title}</Link>;
              if (key === 'status') return <Status status={r.status} />;
              if (key === 'started') return when(r.createdAt);
              return undefined;
            }} />
        )}
      </div>
    </div>
  );
}
