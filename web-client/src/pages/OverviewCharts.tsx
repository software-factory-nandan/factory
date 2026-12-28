// The Overview's charts card: a carousel of charts, of how runs flow from the repository they work on to how they ended,
// how busy the factory has been each day, how long pull requests wait for a person, and how long each workflow's runs
// take. Loaded after the page, with the charting library.
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconButton, preview__Card } from '@carbon/react';
import { ChevronLeft, ChevronRight } from '@carbon/icons-react';
import type { ECElementEvent, EChartsOption } from 'echarts';
import type { Decision, Run, Status as State } from '../lib/factory.ts';
import { useDecisions } from '../lib/github.ts';
import { Chart } from '../components/Chart.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { localDay } from '../components/parts.tsx';

const { Card } = preview__Card;

const DAY = 86_400_000;
const DAYS = 30;
const WEEKS = 13;
const OUTCOMES: [string, State[], string][] = [
  ['Succeeded', ['done'], 'support-success'],
  ['Failed', ['failed'], 'support-error'],
  ['Cancelled', ['cancelled'], 'icon-disabled'],
  ['Skipped', ['skipped'], 'icon-disabled'],
  ['In progress', ['running', 'queued'], 'support-info'],
];

type Token = (name: string) => string;
const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** Text from runs and pull requests, safe in a tooltip (ECharts sets a tooltip's HTML). */
const esc = (text: string) => text.replace(/[&<>"]/g, (c) => `&${({ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' } as Record<string, string>)[c]};`);
const short = (text: string, n = 60) => (text.length > n ? `${text.slice(0, n - 1)}…` : text);
/** The Runs filter (`?status=`) that shows an outcome's runs. */
const STATUS_FILTER: Record<string, string> = { Succeeded: 'succeeded', Failed: 'failed', Cancelled: 'cancelled', 'In progress': 'live' };
const duration = (min: number) => (min < 60 ? `${Math.round(min)} min` : `${Number((min / 60).toFixed(1))} h`);

export default function OverviewCharts({ runs }: { runs: Run[] }) {
  const decided = useDecisions();
  const navigate = useNavigate();
  /** The Runs page, filtered to a workflow and an outcome. */
  const openRuns = (workflow?: string, outcome?: string) => {
    const q = new URLSearchParams();
    if (workflow) q.set('workflow', workflow);
    if (outcome && STATUS_FILTER[outcome]) q.set('status', STATUS_FILTER[outcome]);
    if (q.size) navigate(`/runs?${q}`);
  };
  const today = day(Date.now());

  // Runs of the last 30 days, flowing from the repository they work on, through their workflow, to how they ended.
  const flow = useMemo(() => {
    const recent = runs.filter((r) => r.createdAt >= today - (DAYS - 1) * DAY);
    if (!recent.length) return undefined;
    const links = new Map<string, number>();
    const add = (source: string, target: string) => links.set(`${source}\n${target}`, (links.get(`${source}\n${target}`) ?? 0) + 1);
    for (const r of recent) {
      add(r.target, r.workflowName);
      add(r.workflowName, OUTCOMES.find(([, statuses]) => statuses.includes(r.status))![0]);
    }
    const names = new Set([...links.keys()].flatMap((k) => k.split('\n')));
    // The outcomes are named in a legend under the chart (ECharts' legend lists series, not a Sankey's nodes), so the
    // ribbons run to the chart's edge.
    const outcomes = OUTCOMES.filter(([o]) => names.has(o));
    const workflows = new Set(recent.map((r) => r.workflowName));
    // A node's runs: what flows into it, or for a starting point, out of it.
    const total = (name: string, side: 0 | 1) => [...links].reduce((n, [k, v]) => n + (k.split('\n')[side] === name ? v : 0), 0);
    const option = (token: Token): EChartsOption => ({
      tooltip: {
        trigger: 'item',
        formatter: (p) => {
          const { dataType, name, data } = p as unknown as { dataType: string; name: string; data: { source: string; target: string; value: number } };
          return dataType === 'edge' ? `${esc(data.source)} → ${esc(data.target)}: ${plural(data.value, 'run')}`
            : `${esc(name)}: ${plural(total(name, 1) || total(name, 0), 'run')}`;
        },
      },
      series: [{
        type: 'sankey', left: 0, right: 0, top: 8, bottom: 8, nodeGap: 12, nodeWidth: 12, draggable: false,
        emphasis: { focus: 'adjacency' },
        label: { color: token('text-primary') },
        lineStyle: { color: 'gradient', opacity: 0.35, curveness: 0.5 },
        data: [...names].map((name) => {
          const outcome = OUTCOMES.find(([o]) => o === name);
          return { name, itemStyle: { color: outcome ? token(outcome[2]) : token('interactive') }, ...(outcome ? { label: { show: false } } : {}) };
        }),
        links: [...links].map(([k, value]) => { const [source, target] = k.split('\n'); return { source, target, value }; }),
      }],
    });
    // A workflow opens its runs, an outcome its runs, and a link both of its ends'.
    const open = (p: ECElementEvent) => {
      const { dataType, name, data } = p as unknown as { dataType: string; name: string; data: { source: string; target: string } };
      if (dataType === 'edge') openRuns(workflows.has(data.target) ? data.target : data.source, data.target);
      else openRuns(workflows.has(name) ? name : undefined, name);
    };
    return { option, outcomes, open, count: recent.length };
  }, [runs, today]);

  // Runs started each day of the last 13 weeks, as a calendar: the busier the day, the stronger its colour. Its weeks run
  // Sunday to Saturday, the first a whole one and this one so far.
  const calendar = useMemo(() => {
    // Days by the calendar, not by 24 hours, which a daylight-saving change would put on the wrong date.
    const now = new Date(today);
    const date = (i: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - (WEEKS - 1) * 7 + i).getTime();
    const start = date(0);
    const counts = new Map<string, number>();
    // Each day's runs by outcome, for its tooltip.
    const byOutcome = new Map<string, number[]>();
    for (const r of runs) {
      if (r.createdAt < start) continue;
      const d = localDay(r.createdAt);
      counts.set(d, (counts.get(d) ?? 0) + 1);
      const o = byOutcome.get(d) ?? OUTCOMES.map(() => 0);
      o[OUTCOMES.findIndex(([, statuses]) => statuses.includes(r.status))]++;
      byOutcome.set(d, o);
    }
    if (!counts.size) return undefined;
    const tip = (d: string, n: number) => {
      const when = new Date(`${d}T00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      const split = (byOutcome.get(d) ?? []).map((k, i) => (k ? `${k} ${OUTCOMES[i][0].toLowerCase()}` : '')).filter(Boolean).join(', ');
      return `${when}: ${plural(n, 'run')}${split ? `<br/>${split}` : ''}`;
    };
    const data = Array.from({ length: now.getDay() + (WEEKS - 1) * 7 + 1 }, (_, i) => { const d = localDay(date(i)); return [d, counts.get(d) ?? 0]; });
    const option = (token: Token): EChartsOption => ({
      tooltip: { formatter: (p) => { const [d, n] = (p as unknown as { value: [string, number] }).value; return tip(d, n); } },
      visualMap: {
        min: 0, max: Math.max(...counts.values()), orient: 'horizontal', left: 'center', bottom: 0, itemHeight: 120,
        text: ['More', 'Less'], textStyle: { color: token('text-secondary') }, calculable: false,
        inRange: { color: [token('layer-accent'), token('interactive')] },
      },
      calendar: {
        range: [localDay(start), localDay(today)], left: 32, right: 8, top: 24, bottom: 56, cellSize: ['auto', 'auto'],
        itemStyle: { color: 'transparent', borderColor: token('layer'), borderWidth: 3 },
        splitLine: { show: false }, yearLabel: { show: false },
        dayLabel: { firstDay: 0, nameMap: ['S', 'M', 'T', 'W', 'T', 'F', 'S'], color: token('text-secondary') },
        monthLabel: { color: token('text-secondary') },
      },
      series: [{ type: 'heatmap', coordinateSystem: 'calendar', data }],
    });
    return { option, count: [...counts.values()].reduce((a, b) => a + b, 0) };
  }, [runs, today]);

  // How long each pull request of the last 30 days waited for a person: a dot for each, when it opened and how long until
  // it was merged or closed, over a line at the median.
  const waiting = useMemo(() => {
    const start = today - (DAYS - 1) * DAY;
    const ended = (decided.data ?? []).filter((d) => d.closedAt && d.createdAt >= start);
    if (!ended.length) return undefined;
    const wait = (d: Decision) => (d.closedAt! - d.createdAt) / 60_000;
    const typical = median(ended.map(wait));
    const longest = Math.max(...ended.map(wait));
    const step = 60 * Math.ceil(longest / 360);
    const kinds: [string, Decision['state'], string][] = [['Merged', 'merged', 'interactive'], ['Closed', 'closed', 'support-error']];
    // Each series' pull requests, in the order of its dots, for their tooltips and clicks.
    const bySeries = kinds.map(([, state]) => ended.filter((d) => d.state === state));
    const at = (p: unknown) => { const { seriesIndex, dataIndex } = p as { seriesIndex: number; dataIndex: number }; return bySeries[seriesIndex][dataIndex]; };
    const option = (token: Token): EChartsOption => ({
      tooltip: { trigger: 'item', formatter: (p) => { const d = at(p); return `<b>${esc(d.repo)} #${d.number}</b><br/>${esc(short(d.title))}<br/>${d.state === 'merged' ? 'Merged' : 'Closed'} after ${duration(wait(d))}`; } },
      legend: { bottom: 0, textStyle: { color: token('text-secondary') } },
      grid: { left: 0, right: 16, top: 16, bottom: 40, containLabel: true },
      xAxis: { type: 'time', min: start, max: today + DAY, splitLine: { show: false } },
      // Whole hours, once a wait takes hours.
      yAxis: { type: 'value', ...(longest > 120 ? { interval: step, max: step * Math.ceil(longest / step) } : {}), axisLabel: { formatter: (v: number) => duration(v) } },
      series: kinds.map(([name, , color], i) => ({
        type: 'scatter', name, symbolSize: 10, itemStyle: { color: token(color), opacity: 0.85 },
        data: bySeries[i].map((d) => [d.createdAt, wait(d)]),
        ...(i === 0 ? { markLine: {
          silent: true, symbol: 'none', lineStyle: { color: token('text-secondary'), type: 'dashed' },
          label: { formatter: `Median ${duration(typical)}`, color: token('text-secondary'), position: 'insideEndTop' },
          data: [{ yAxis: typical }],
        } } : {}),
      })),
    });
    // A dot opens its pull request.
    return { option, open: (p: ECElementEvent) => navigate(`/decisions/${at(p).id}`), count: ended.length };
  }, [decided.data, today, navigate]);

  // How long each workflow's succeeded runs take, the median, shortest first.
  const perWorkflow = useMemo(() => {
    const minutes = new Map<string, number[]>();
    for (const r of runs) {
      if (r.status !== 'done' || !r.finishedAt) continue;
      minutes.set(r.workflowName, [...(minutes.get(r.workflowName) ?? []), (r.finishedAt - r.createdAt) / 60_000]);
    }
    const rows = [...minutes].map(([name, xs]) => [name, Math.round(median(xs) * 10) / 10] as const).sort((a, b) => a[1] - b[1]);
    const tip = (name: string) => {
      const xs = minutes.get(name)!;
      return `<b>${esc(name)}</b><br/>Median ${duration(median(xs))} over ${plural(xs.length, 'run')}<br/>Fastest ${duration(Math.min(...xs))}, slowest ${duration(Math.max(...xs))}`;
    };
    // One series in one colour, so no legend: the card's title says what the bars are.
    return rows.length ? (token: Token): EChartsOption => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (p) => tip((p as unknown as { name: string }[])[0].name) },
      grid: { left: 0, right: 16, top: 8, bottom: 0, containLabel: true },
      xAxis: { type: 'value', axisLabel: { formatter: '{value} min' } },
      yAxis: { type: 'category', data: rows.map(([name]) => name), axisLabel: { width: 160, overflow: 'truncate' } },
      series: [{ type: 'bar', name: 'Median', data: rows.map(([, m]) => m), barMaxWidth: 24, itemStyle: { color: token('interactive') } }],
    }) : undefined;
  }, [runs]);

  const noRuns = <EmptyState kind="no-data" size="sm" title="No runs yet" subtitle="Runs appear here when something happens on a repository, or when you run a workflow." />;
  const slides = [
    {
      label: flow ? `Last ${DAYS} days · ${plural(flow.count, 'run')}` : `Last ${DAYS} days`, title: 'How runs flow',
      chart: flow ? (
        <div className="chart-with-legend">
          <Chart option={flow.option} onClick={flow.open} label={`Runs of the last ${DAYS} days, from their repository, through their workflow, to how they ended`} />
          <ul className="chart-legend" aria-label="Outcomes">
            {flow.outcomes.map(([name, , t]) => <li key={name}><span style={{ background: `var(--cds-${t})` }} />{name}</li>)}
          </ul>
        </div>
      ) : noRuns,
    },
    {
      label: calendar ? `Last ${WEEKS} weeks · ${plural(calendar.count, 'run')}` : `Last ${WEEKS} weeks`, title: 'Runs per day',
      chart: calendar ? (
        <Chart option={calendar.option} label={`Runs started each day of the last ${WEEKS} weeks`}
          onClick={(p) => { const [d, n] = p.value as [string, number]; if (n) navigate(`/runs?search=${d}`); }} />
      ) : noRuns,
    },
    {
      label: waiting ? `Last ${DAYS} days · ${plural(waiting.count, 'pull request')}` : `Last ${DAYS} days`, title: 'Time waiting on you',
      chart: decided.error ? <EmptyState kind="error" size="sm" title="Could not load" subtitle={decided.error.message} />
        : waiting ? <Chart option={waiting.option} onClick={waiting.open} label={`How long each pull request of the last ${DAYS} days waited for a person`} />
        : <EmptyState kind="no-data" size="sm" title="No decisions yet" subtitle="Bob's pull requests show here once someone merges or closes them." />,
    },
    {
      label: 'Median, succeeded runs', title: 'Time per run',
      chart: perWorkflow ? <Chart option={perWorkflow} onClick={(p) => openRuns(p.name, 'Succeeded')} label="Median minutes a succeeded run takes, per workflow" />
        : <EmptyState kind="no-data" size="sm" title="No finished runs yet" subtitle="A workflow shows here once one of its runs succeeds." />,
    },
  ];
  // The slides sit side by side in a track that snaps to one at a time: the arrows scroll it, and so does a swipe.
  const track = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const go = (i: number) => track.current?.scrollTo({ left: i * track.current.clientWidth });
  const { label, title } = slides[shown];

  return (
    <Card className="overview-charts">
      <Card.Header actions={
        <Card.Actions>
          <Card.Action>
            <IconButton kind="ghost" size="sm" align="bottom" label="Previous chart" disabled={shown === 0} onClick={() => go(shown - 1)}><ChevronLeft /></IconButton>
          </Card.Action>
          <Card.Action>
            <IconButton kind="ghost" size="sm" align="bottom" label="Next chart" disabled={shown === slides.length - 1} onClick={() => go(shown + 1)}><ChevronRight /></IconButton>
          </Card.Action>
        </Card.Actions>
      }>
        <Card.Title label={`${label} · ${shown + 1} of ${slides.length}`}><span aria-live="polite">{title}</span></Card.Title>
      </Card.Header>
      <Card.Body>
        <div ref={track} className="overview-charts__track" onScroll={(e) => setShown(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
          {slides.map((sl, i) => (
            <div key={sl.title} className="overview-charts__slide" role="group" aria-roledescription="slide" aria-label={sl.title} inert={i !== shown}>{sl.chart}</div>
          ))}
        </div>
      </Card.Body>
    </Card>
  );
}
