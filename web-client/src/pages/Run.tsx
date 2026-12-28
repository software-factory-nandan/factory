// One run. Graph shows the workflow as it was for this run, with each step's state; Jobs lists what GitHub Actions did.
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Accordion, AccordionItem, Breadcrumb, BreadcrumbItem, Button, InlineNotification, PageHeader, preview__Card, Tab, TabList, Tabs } from '@carbon/react';
import { Launch } from '@carbon/icons-react';
import { PageState, RequestError } from '../components/ErrorPage.tsx';
import { Graph } from '../components/Graph.tsx';
import { KeyValues, Status, when } from '../components/parts.tsx';
import { isLive, type Job, type Run } from '../lib/factory.ts';
import { cancelRun, rerun, useAction, useMe, useRun, useWorkflow } from '../lib/github.ts';
import { stepStates } from '../lib/workflow.ts';

const { Card } = preview__Card;
const RUNS = { text: 'Go to runs', to: '/runs' };
/** gh-aw's jobs, in a person's words. */
const JOBS: Record<string, string> = { activation: 'Prepare', agent: 'Bob works', safe_outputs: 'Check and publish', push_repo_memory: 'Save memory', conclusion: 'Report' };
const minutes = (from?: number, to = Date.now()) => { if (!from) return '—'; const s = Math.max(0, Math.round((to - from) / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };

export function RunPage() {
  const { id } = useParams();
  const query = useRun(id!);
  const run = query.data?.run;
  const wf = useWorkflow(run?.workflowId, run?.sha);
  const me = useMe().data;
  const cancel = useAction(cancelRun);
  const again = useAction(rerun);
  const [tab, setTab] = useState(0);
  if (!run) return <PageState loading="Loading run" error={query.error} what="Run" back={RUNS} onRetry={() => query.refetch()} />;
  const { jobs } = query.data!;
  const problem = cancel.error ?? again.error;
  const link = (key: string, text: string, href: string, kind: 'tertiary' | 'ghost') => ({
    id: key, menuItem: { label: text, onClick: () => window.open(href, '_blank', 'noreferrer') },
    body: <Button kind={kind} size="md" renderIcon={Launch} href={href} target="_blank" rel="noreferrer">{text}</Button>,
  });
  // Carbon gives the button and its menu item the action's own onClick, in place of the button's.
  const actions = [
    link('log', 'Log on GitHub', run.url, 'ghost'),
    ...(run.issue ? [link('source', `Open #${run.issue}`, `https://github.com/${run.target}/issues/${run.issue}`, 'tertiary')] : []),
    ...(!me?.canRun ? [] : [isLive(run)
      ? { id: 'cancel', onClick: () => cancel.mutate([run.id]), menuItem: { label: 'Cancel run', kind: 'danger' as const }, body: <Button kind="danger--tertiary" size="md" disabled={cancel.isPending}>Cancel run</Button> }
      : { id: 'again', onClick: () => again.mutate([run.id]), menuItem: { label: 'Run again' }, body: <Button kind="tertiary" size="md" disabled={again.isPending}>Run again</Button> }]),
  ];
  return (
    <div className={tab === 0 ? 'page page--fill run' : 'page run'}>
      <PageHeader.Root>
        <PageHeader.BreadcrumbBar border={false}>
          <Breadcrumb noTrailingSlash>
            <BreadcrumbItem><Link to="/runs">Runs</Link></BreadcrumbItem>
            <BreadcrumbItem><Link to={`/workflows/${run.workflowId}`}>{run.workflowName}</Link></BreadcrumbItem>
            <BreadcrumbItem isCurrentPage>#{run.number}</BreadcrumbItem>
          </Breadcrumb>
        </PageHeader.BreadcrumbBar>
        <PageHeader.Content title={`${run.workflowName} · ${run.title}`} pageActions={<PageHeader.ContentPageActions menuButtonLabel="Actions" actions={actions} />}>
          <PageHeader.ContentText>{when(run.createdAt)} · {minutes(run.createdAt, run.finishedAt)}</PageHeader.ContentText>
        </PageHeader.Content>
        <PageHeader.TabBar tags={<span className="run__status"><Status status={run.status} /></span>}>
          <Tabs selectedIndex={tab} onChange={({ selectedIndex }) => setTab(selectedIndex)}><TabList aria-label="Run"><Tab>Graph</Tab><Tab>Jobs</Tab></TabList></Tabs>
        </PageHeader.TabBar>
      </PageHeader.Root>
      {tab === 0 && (wf.data
        ? <Graph wf={wf.data} states={stepStates(wf.data, jobs)}>{problem && <div className="graph__note"><Problem text={problem.message} /></div>}</Graph>
        : wf.error ? <RequestError error={wf.error} what="Workflow" notFound="This run's workflow file is gone" back={RUNS} onRetry={() => wf.refetch()} />
        : <PageState loading="Loading the workflow" what="Workflow" back={RUNS} onRetry={() => wf.refetch()} />)}
      {tab === 1 && <div className="page-body">{problem && <Problem text={problem.message} />}<Jobs run={run} jobs={jobs} /></div>}
    </div>
  );
}

const Problem = ({ text }: { text: string }) => <InlineNotification kind="error" title="GitHub refused" subtitle={text} lowContrast hideCloseButton />;

function Jobs({ run, jobs }: { run: Run; jobs: Job[] }) {
  return (
    <div className="run__jobs">
      <Card>
        <Card.Header><Card.Title>Jobs</Card.Title></Card.Header>
        <Card.Body>
          <Accordion isFlush>
            {jobs.map((j) => (
              <AccordionItem key={j.id} open={j.status === 'failed'} title={
                <span className="ends"><span>{JOBS[j.name] ?? j.name}</span><span className="run__job"><span className="secondary">{minutes(j.startedAt, j.finishedAt)}</span><Status status={j.status} /></span></span>
              }>
                <ul className="plain-list">{j.steps.map((s, i) => <li key={i}><Status status={s.status} label={s.name} /></li>)}</ul>
              </AccordionItem>
            ))}
          </Accordion>
        </Card.Body>
      </Card>
      <Card>
        <Card.Header><Card.Title>Details</Card.Title></Card.Header>
        <Card.Body>
          <KeyValues flush entries={[
            ['Status', <Status status={run.status} />], ['Started', when(run.createdAt)], ['Finished', when(run.finishedAt)], ['Repository', run.target],
            ['Issue or PR', run.issue ? `#${run.issue}` : '—'], ['Workflow version', run.sha.slice(0, 7)],
          ]} />
        </Card.Body>
      </Card>
    </div>
  );
}
