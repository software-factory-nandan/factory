import { Breadcrumb, BreadcrumbItem, Button, Link, SkeletonText, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from '@carbon/react';
import { useQueries } from '@tanstack/react-query';
import { assign, cancelRun, getCost, rerun } from '../github';
import { useAction, useFactory } from '../hooks';
import { duration, isActive, numberOf, storyOf, titleOf, type Run } from '../model';
import { Problem, Title } from '../ui';

const when = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function Story({ repo, number }: { repo: string; number: number }) {
  const { items, loading, error } = useFactory();
  const item = items.find((item) => item.repo === repo && (item.issue?.number === number || item.pull?.number === number));
  const costs = useQueries({ queries: (item?.runs ?? []).filter((run) => !isActive(run)).map((run) => ({ queryKey: ['cost', run.id, run.ended], queryFn: () => getCost(run), staleTime: Infinity })) });
  const known = costs.flatMap(({ data }) => (typeof data === 'number' ? [data] : []));
  const give = useAction(() => assign(repo, item!.issue!.number));

  if (!item) return loading ? <SkeletonText paragraph lineCount={6} /> : <><Problem error={error} /><Title text={<Link href="#/work">Back to Work</Link>}>There is no such item</Title></>;
  return (
    <>
      <Breadcrumb noTrailingSlash><BreadcrumbItem href="#/work">Work</BreadcrumbItem></Breadcrumb>
      <Title
        text={`${repo} #${numberOf(item)} · ${item.status.stage} · ${item.status.text}`}
        actions={
          <>
            {item.issue && <Button kind="ghost" size="md" href={item.issue.url} target="_blank" rel="noreferrer">Open issue</Button>}
            {item.pull && <Button kind={item.status.stage === 'Decide' ? 'primary' : 'ghost'} size="md" href={item.pull.url} target="_blank" rel="noreferrer">Open pull request</Button>}
            {item.status.assign && <Button size="md" disabled={give.isPending} onClick={() => give.mutate(undefined)}>Assign to Bob</Button>}
          </>
        }
      >
        {titleOf(item)}
      </Title>
      <Problem error={error} title="Some of this page could not be loaded" />
      <Problem error={give.error} />
      <TableContainer>
        <Table aria-label="What happened">
          <TableHead><TableRow>{['When', 'What', 'Result', 'Time', 'Bobcoins', 'Actions'].map((name) => <TableHeader key={name}>{name}</TableHeader>)}</TableRow></TableHead>
          <TableBody>
            {storyOf(item).map(({ at, text, url, run }) => (
              <TableRow key={at + url + text}>
                <TableCell className="nowrap">{when.format(new Date(at))}</TableCell>
                <TableCell><Link href={url} target="_blank" rel="noreferrer">{text}</Link></TableCell>
                {run ? <RunCells run={run} cost={costs[item.runs.filter((run) => !isActive(run)).indexOf(run)]?.data} /> : <TableCell colSpan={4} />}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <p className="hint">
        {known.length ? `${known.reduce((sum, cost) => sum + cost, 0).toFixed(2)} Bobcoins in ${known.length} of ${item.runs.length} runs. ` : ''}
        {known.length < costs.length && !costs.some((cost) => cost.isPending) && 'A dash means the run left no note of its cost.'}
      </p>
    </>
  );
}

const RESULT: Record<string, string> = { success: 'Finished', failure: 'Failed', cancelled: 'Cancelled', timed_out: 'Ran out of time', skipped: 'Skipped' };

function RunCells({ run, cost }: { run: Run; cost?: number | null }) {
  const active = isActive(run);
  const act = useAction(() => (active ? cancelRun(run) : rerun(run)));
  return (
    <>
      <TableCell>{active ? 'Running' : (RESULT[run.conclusion ?? ''] ?? run.conclusion)}</TableCell>
      <TableCell className="nowrap">{duration(run.started, active ? Date.now() : run.ended)}</TableCell>
      <TableCell>{cost?.toFixed(2) ?? '—'}</TableCell>
      <TableCell>
        {(active || run.conclusion !== 'success') && <Button kind="ghost" size="sm" disabled={act.isPending || act.isSuccess} onClick={() => act.mutate(undefined)}>{active ? 'Cancel run' : 'Run again'}</Button>}
        <Problem error={act.error} />
      </TableCell>
    </>
  );
}
