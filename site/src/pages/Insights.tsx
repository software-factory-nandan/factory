import { Dropdown, SkeletonText, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from '@carbon/react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { getCosts, getHistory } from '../github';
import { useFactory } from '../hooks';
import { isActive, pullNumbers, runNumbers, span } from '../model';
import { Problem, Title } from '../ui';

const PERIODS = [7, 30, 90];
const percent = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : '—');

export function Insights() {
  const [days, setDays] = useState(30);
  const since = useMemo(() => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 19) + 'Z', [days]);
  const { items, targets, loading, error } = useFactory();
  const repos = targets.map((target) => target.repo);
  const runs = useQuery({ queryKey: ['history', since, repos], queryFn: async () => (await getHistory(since)).filter((run) => repos.includes(run.repo)), enabled: !!repos.length });
  const costs = useQuery({ queryKey: ['costs', since, runs.dataUpdatedAt], queryFn: () => getCosts(runs.data!.filter((run) => !isActive(run))), enabled: !!runs.data });

  const rows = runs.data && costs.data ? runNumbers(runs.data, costs.data) : [];
  const pulls = targets.map((target) => pullNumbers(target.repo, items, since));
  const sum = <T,>(list: T[], of: (one: T) => number) => list.reduce((total, one) => total + of(one), 0);
  const total = sum(rows, (row) => row.runs), known = sum(rows, (row) => row.costed), ended = runs.data?.filter((run) => !isActive(run)).length ?? 0;

  return (
    <>
      <Title text="What Bob cost, and what came of it." actions={<Dropdown id="period" size="md" className="period" titleText="Period" hideLabel label="Period" items={PERIODS} itemToString={(days) => `Last ${days} days`} selectedItem={days} onChange={({ selectedItem }) => setDays(selectedItem ?? 30)} />}>Insights</Title>
      <Problem error={error ?? runs.error ?? costs.error} title="Some of this page could not be loaded" />
      {loading || (runs.isPending && !!repos.length) || (costs.isPending && !!repos.length && !costs.error && !runs.error) ? <SkeletonText paragraph lineCount={8} /> : (
        <>
          <dl className="numbers">
            <div><dt>Bobcoins</dt><dd>{known ? sum(rows, (row) => row.cost).toFixed(2) : '—'}</dd></div>
            <div><dt>Runs that succeeded</dt><dd>{percent(sum(rows, (row) => row.succeeded), total)}</dd></div>
            <div><dt>Pull requests merged</dt><dd>{sum(pulls, (pull) => pull.merged)}</dd></div>
          </dl>
          {known < ended && <p className="hint">Only {known} of {ended} runs left a note of their cost, so Bobcoins are too low.</p>}
          <section aria-labelledby="runs">
            <h2 id="runs">Runs</h2>
            <Numbers label="Runs" names={['Repository', 'Workflow', 'Runs', 'Succeeded', 'Usual time', 'Bobcoins', 'Bobcoins per run']} rows={rows.map((row) => [row.repo, row.workflow, row.runs, percent(row.succeeded, row.runs), span(row.time), row.costed ? row.cost.toFixed(2) : '—', row.costed ? (row.cost / row.costed).toFixed(2) : '—'])} />
          </section>
          <section aria-labelledby="pulls">
            <h2 id="pulls">Bob's pull requests</h2>
            <Numbers label="Bob's pull requests" names={['Repository', 'Opened', 'Merged', 'Closed unmerged', 'Usual time from issue to merge', 'Repairs of failed checks']} rows={pulls.map((pull) => [pull.repo, pull.opened, pull.merged, pull.closed, span(pull.time), pull.repairs])} />
          </section>
          <p className="hint">Usual time is the median. Cancelled runs count only for their cost. Only current targets are shown, with their 50 last changed pull requests.</p>
        </>
      )}
    </>
  );
}

const Numbers = ({ label, names, rows }: { label: string; names: string[]; rows: (string | number)[][] }) => (
  <TableContainer>
    <Table aria-label={label}>
      <TableHead><TableRow>{names.map((name) => <TableHeader key={name}>{name}</TableHeader>)}</TableRow></TableHead>
      <TableBody>{rows.map((row) => <TableRow key={`${row[0]} ${row[1]}`}>{row.map((cell, i) => <TableCell key={names[i]}>{cell}</TableCell>)}</TableRow>)}</TableBody>
    </Table>
    {!rows.length && <p className="empty">Nothing in this period.</p>}
  </TableContainer>
);
