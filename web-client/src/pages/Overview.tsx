// The home page: what the workflows did today and what is waiting for a person, and how runs have gone lately.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ContentSwitcher, preview__Card, ScrollGradient, SkeletonPlaceholder, SkeletonText, Switch, UserAvatar } from '@carbon/react';
import { Cascade } from '@carbon-labs/react-cascade';
import type { Run, Status as State } from '../lib/factory.ts';
import { useDecisions, useRuns } from '../lib/github.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { PageTitle } from '../components/Page.tsx';
import { Status, when } from '../components/parts.tsx';

const { Card } = preview__Card;

/** Props that make a clickable Card a router link (Card's types do not list a link's `to`). */
const linkTo = (to: string) => ({ as: Link, clickable: true, to });

const startOfToday = () => new Date().setHours(0, 0, 0, 0);

/** The charts load with their library after the page, while its runs load. */
const useCharts = () => useQuery({ queryKey: ['charts'], queryFn: () => import('./OverviewCharts.tsx'), staleTime: Infinity });

const FILTERS: [string, State[] | undefined][] = [['All', undefined], ['Live', ['queued', 'running']], ['Failed', ['failed']]];

export function OverviewPage() {
  const runs = useRuns();
  const decisions = useDecisions();
  const charts = useCharts().data;
  const today = startOfToday();
  const all = runs.data ?? [];
  const count = (status: State[], sinceToday = false) =>
    all.filter((r) => status.includes(r.status) && (!sinceToday || (r.finishedAt ?? r.createdAt) >= today)).length;
  // A count shows only once its data has loaded: a dash while loading or when it could not load, never a false 0.
  const stats: [string, State | 'waiting', string, number | undefined, string][] = [
    ['Running', 'running', '/runs?status=live', runs.data && count(['running', 'queued']), 'Live runs'],
    ['Waiting for you', 'waiting', '/decisions', decisions.data?.filter((d) => d.state === 'open').length, 'Open pull requests'],
    ['Succeeded today', 'done', '/runs?status=succeeded', runs.data && count(['done'], true), 'Runs that finished today'],
    ['Failed today', 'failed', '/runs?status=failed', runs.data && count(['failed'], true), 'Runs that failed today'],
  ];

  return (
    <div className="page overview">
      <PageTitle title="Overview" text="What Bob did today, and what is waiting for you." />
      <div className="page-body">
        {/* The page's main cards cascade in. */}
        <Cascade className="stats">
          {stats.map(([label, status, to, n, help]) => (
            <Card key={label} {...linkTo(to)} aria-label={`${label}: ${n ?? 'unknown'}`} className="stat">
              <Card.Body>
                <Status status={status} label={label} />
                <p className="stat__n">{n ?? '–'}</p>
                <p className="stat__help">{help}</p>
              </Card.Body>
            </Card>
          ))}
        </Cascade>
        {/* The lower row cascades in after the stat cards (carbon-overrides.scss → Cascade). */}
        <Cascade className="overview__lower">
          <div className="overview__charts">
            {runs.error ? <Failed error={runs.error} /> : !runs.data || !charts ? <ChartsSkeleton />
              : <charts.default runs={runs.data} />}
          </div>
          <Activity runs={runs.data} error={runs.error} />
        </Cascade>
      </div>
    </div>
  );
}

/** The latest runs, newest first, filtered by a content switcher. */
function Activity({ runs, error }: { runs: Run[] | undefined; error: Error | null }) {
  const [filter, setFilter] = useState(0);
  const statuses = FILTERS[filter][1];
  const shown = (runs ?? []).filter((r) => !statuses || statuses.includes(r.status)).slice(0, 8);
  return (
    <section className="feed" aria-label="Activity">
      <ContentSwitcher size="md" className="feed__filters" selectedIndex={filter}
        onChange={({ index }) => setFilter(index ?? 0)}>
        {FILTERS.map(([label]) => <Switch key={label} name={label} text={label} />)}
      </ContentSwitcher>
      {error ? <Failed error={error} /> : !runs ? (
        <ul className="feed__list" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <li key={i} className="feed__item">
              <SkeletonPlaceholder className="feed__avatar-skeleton" />
              <div className="feed__text"><SkeletonText /><SkeletonText width="40%" /></div>
            </li>
          ))}
        </ul>
      ) : shown.length === 0 ? (
        <EmptyState kind="no-data" size="sm" title="No runs here yet"
          subtitle={statuses ? 'No run is in this state.' : 'Runs appear here when something happens on a repository, or when you run a workflow.'} />
      ) : (
        <ScrollGradient className="feed__scroll" color="var(--workspace-fill)"><ul className="feed__list">
          {shown.map((r) => (
            <li key={r.id} className="feed__item">
              <UserAvatar name={r.workflowName} size="sm" />
              <div className="feed__text">
                <p className="feed__what">
                  <b>{r.workflowName}</b> <Link to={`/runs/${r.id}`} className="cds--link">{r.title}</Link>
                </p>
                <div className="feed__meta"><Status status={r.status} /><time>{when(r.createdAt)}</time></div>
              </div>
            </li>
          ))}
        </ul></ScrollGradient>
      )}
    </section>
  );
}

/** The charts card while the runs or the charts load: its header and a placeholder for the chart. */
function ChartsSkeleton() {
  return (
    <Card className="overview-charts" aria-busy="true">
      <Card.Header><div className="overview-charts__skeleton-title"><SkeletonText width="12rem" /><SkeletonText heading width="10rem" /></div></Card.Header>
      <Card.Body><SkeletonPlaceholder className="overview-charts__skeleton-chart" /></Card.Body>
    </Card>
  );
}

/** A part of the overview that could not load (each card says so for itself). */
function Failed({ error }: { error: Error }) {
  return <EmptyState kind="error" size="sm" title="Could not load" subtitle={error.message} />;
}
