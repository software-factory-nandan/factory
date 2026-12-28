// Bob's pull requests in a list beside the selected one: what he says about it, the repository's own checks and the
// reviews. A person reads the change, approves and merges it on GitHub.
import { useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Breadcrumb, BreadcrumbItem, Button, ContainedList, ContainedListItem, ContentSwitcher, IconButton, PageHeader, ScrollGradient, SkeletonText, Switch, Tag,
} from '@carbon/react';
import { ArrowLeft, Launch } from '@carbon/icons-react';
import { EmptyState } from '../components/EmptyState.tsx';
import { ErrorPage, RequestError } from '../components/ErrorPage.tsx';
import { Markdown } from '../components/Markdown.tsx';
import { Helper, KeyValues, Status, when } from '../components/parts.tsx';
import { APP, type Decision } from '../lib/factory.ts';
import { useDecisions, usePullState } from '../lib/github.ts';

const STATE = { open: 'Open', merged: 'Merged', closed: 'Closed' };

export function DecisionsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const all = useDecisions();
  // An address opens the list its pull request is in.
  const named = all.data?.find((d) => d.id === id);
  const [picked, setPicked] = useState<'open' | 'decided'>('open');
  const view = named ? (named.state === 'open' ? 'open' : 'decided') : picked;
  const lists = { open: all.data?.filter((d) => d.state === 'open') ?? [], decided: all.data?.filter((d) => d.state !== 'open') ?? [] };
  const shown = lists[view];
  const selected = named ?? shown[0];
  const back = { text: 'Go to the overview', to: '/' };
  if (all.error && !all.data) return <RequestError error={all.error} what="Decisions" back={back} onRetry={() => all.refetch()} />;
  if (id && all.data && !named) return <ErrorPage status={404} title="Pull request not found" back={[{ text: 'Go to decisions', to: '/decisions' }]} />;
  return (
    <div className={id ? 'page decisions decisions--task' : 'page decisions'}>
      <aside className="decisions__list" aria-label="Decisions">
        <div className="decisions__head">
          <h1 className="decisions__title">Decisions</h1>
          <ContentSwitcher size="md" selectedIndex={view === 'open' ? 0 : 1} onChange={({ index }) => { setPicked(index === 0 ? 'open' : 'decided'); navigate('/decisions'); }}>
            <Switch name="open" text={all.data ? `Open · ${lists.open.length}` : 'Open'} />
            <Switch name="decided" text="Decided" />
          </ContentSwitcher>
        </div>
        <ScrollGradient className="decisions__scroll" color="var(--workspace-fill)"><div className="decisions__scroll-items">
          {(all.isPending || shown.length > 0) && (
            <ContainedList label={view === 'open' ? 'Open pull requests' : 'Decided pull requests'} kind="on-page" size="lg" className="decisions__items" aria-busy={all.isPending}>
              {all.isPending ? [0, 1, 2].map((i) => (
                <ContainedListItem key={i}><span className="decisions__item"><SkeletonText width="70%" /><SkeletonText width="45%" /></span></ContainedListItem>
              )) : shown.map((d) => (
                <ContainedListItem key={d.id} onClick={() => navigate(`/decisions/${d.id}`)} className={d.id === selected?.id ? 'is-current' : undefined}>
                  <span className="decisions__item">
                    <span className="one-line decisions__item-title">{d.title}</span>
                    <span className="secondary one-line">{d.repo} #{d.number} · {when(d.createdAt)}</span>
                  </span>
                </ContainedListItem>
              ))}
            </ContainedList>
          )}
        </div></ScrollGradient>
      </aside>
      {selected ? <Detail key={selected.id} decision={selected} /> : (
        <div className="decisions__detail decisions__none">
          {all.data && (view === 'open'
            ? <EmptyState kind="notification" title="Nothing needs you" subtitle="Bob's open pull requests appear here." />
            : <EmptyState kind="no-data" title="No decisions yet" subtitle="Pull requests you merge or close appear here." />)}
        </div>
      )}
    </div>
  );
}

function Detail({ decision: d }: { decision: Decision }) {
  const navigate = useNavigate();
  const pull = usePullState(d.repo, d.number, d.state === 'open');
  const { checks, reviews } = pull.data ?? {};
  const count = checks && [checks.failed && `${checks.failed} failed`, checks.running && `${checks.running} running`, checks.passed && `${checks.passed} passed`].filter(Boolean).join(', ');
  const said = (by: string, state: string) => `${by.startsWith(APP) ? 'Bob' : by} ${{ APPROVED: 'approved', CHANGES_REQUESTED: 'asked for changes', DISMISSED: 'reviewed (dismissed)' }[state] ?? 'commented'}`;
  return (
    <section className="decisions__detail" aria-label={d.title}>
      <PageHeader.Root>
        <PageHeader.BreadcrumbBar border={false}>
          <IconButton className="decisions__back" kind="ghost" size="sm" label="Back to decisions" align="bottom-start" onClick={() => navigate('/decisions')}><ArrowLeft /></IconButton>
          <Breadcrumb noTrailingSlash>
            <BreadcrumbItem><RouterLink to="/decisions">Decisions</RouterLink></BreadcrumbItem>
            <BreadcrumbItem isCurrentPage>{d.repo} #{d.number}</BreadcrumbItem>
          </Breadcrumb>
        </PageHeader.BreadcrumbBar>
        <PageHeader.Content title={d.title}>
          <div className="decisions__meta">
            <PageHeader.ContentText>{when(d.createdAt)}</PageHeader.ContentText>
            <span className="decisions__tags">{d.labels.map((l) => <Tag key={l} size="sm" type="gray">{l}</Tag>)}{d.draft && d.state === 'open' && <Tag size="sm" type="blue">Draft</Tag>}</span>
          </div>
        </PageHeader.Content>
      </PageHeader.Root>
      <ScrollGradient className="decisions__body" color="var(--workspace-fill)"><div className="decisions__body-content">
        <KeyValues entries={[
          ['State', d.closedAt ? `${STATE[d.state]} ${when(d.closedAt)}` : STATE[d.state]],
          ['Checks', pull.error ? pull.error.message : !checks ? 'Loading' : !count ? 'None' : <Status status={checks.failed ? 'failed' : checks.running ? 'running' : 'done'} label={count} />],
          ['Reviews', pull.error ? '—' : !reviews ? 'Loading' : reviews.length ? <ul className="plain-list">{reviews.map((r, i) => <li key={i}>{said(r.by, r.state)}, {when(r.at)}</li>)}</ul> : 'None yet'],
        ]} />
        {d.body ? <Markdown text={d.body} /> : <Helper>Bob wrote no description.</Helper>}
      </div></ScrollGradient>
      <div className="decision-bar">
        <div className="decision-bar__row">
          <Button size="md" renderIcon={Launch} kind={d.state === 'open' ? 'primary' : 'tertiary'} href={d.url} target="_blank" rel="noreferrer">{d.state === 'open' ? 'Review on GitHub' : 'Open on GitHub'}</Button>
          {d.state === 'open' && <Helper>Approve, ask for changes or merge there. Bob acts on what you ask.</Helper>}
        </div>
      </div>
    </section>
  );
}
