// What the pages show, worked out from what GitHub says. Pure, so it can be tested. The rules are those of route.js:
// see specs/factory.md.
export const ACCOUNT = 'software-factory-nandan';
export const FACTORY = `${ACCOUNT}/factory`;
export const BOT = 'factory-nandan'; // the App, as GraphQL names it

export type Workflow = 'bug-hunt' | 'triage' | 'build' | 'review' | 'revise';
export const WORKFLOWS: Workflow[] = ['bug-hunt', 'triage', 'build', 'review', 'revise'];
/** The labels the workflows and people use. The router makes repair-1 and repair-2 itself. */
export const LABELS = ['bug', 'feature', 'question', 'duplicate', 'needs-info', 'needs-person', 'ready-to-build', 'factory', 'priority/p0', 'priority/p1', 'priority/p2'];
export type Target = { repo: string; base: string; stage: 'live' | 'staged'; workflows: Workflow[]; setup?: string; test?: string; notes?: string[] };
export type Run = { id: number; workflow: Workflow; repo: string; number: number | null; status: string; conclusion: string | null; url: string; started: string; ended: string };
export type Issue = { id: string; number: number; title: string; url: string; created: string; updated: string; closed: boolean; labels: string[]; assignees: string[]; author: string; trusted: boolean };
export type Pull = {
  number: number; title: string; url: string; body: string; created: string; updated: string; author: string; closed: boolean; merged: string | null; labels: string[];
  checks: string | null; reviews: { author: string; state: string; at: string; url: string }[];
};
/** Who has to act next. */
export type Turn = 'you' | 'bob' | 'done';
export type Stage = 'Triage' | 'Assign' | 'Build' | 'Review' | 'Decide' | 'Done';
export type Status = { turn: Turn; stage: Stage; text: string; assign?: boolean };
export type Item = { repo: string; issue: Issue | null; pull: Pull | null; runs: Run[]; status: Status };

/** Workflow files by name. Older runs have an older one. */
export const NAMES: Record<string, Workflow> = { 'bug-hunt': 'bug-hunt', triage: 'triage', build: 'build', review: 'review', revise: 'revise', respond: 'revise' };

/** A run's title is "build owner/name #3", see `run-name` in each workflow. Runs of before the restart have a word more. */
export function parseRun(run: { id: number; display_title: string; status: string; conclusion: string | null; html_url: string; run_started_at: string; updated_at: string }): Run | null {
  const [, name, repo, number] = /^([a-z-]+) (\S+\/\S+?)(?: #(\d+))?(?: \S+)?$/.exec(run.display_title) ?? [];
  if (!name || !NAMES[name]) return null;
  return { id: run.id, workflow: NAMES[name], repo, number: number ? Number(number) : null, status: run.status, conclusion: run.conclusion, url: run.html_url, started: run.run_started_at, ended: run.updated_at };
}

export const closes = (body: string) => Number(/\bCloses #(\d+)\b/i.exec(body)?.[1]) || null;
export const isActive = (run: Run) => run.status !== 'completed';

const DOING: Record<Workflow, [Stage, string]> = {
  'bug-hunt': ['Triage', 'Bob is looking for bugs'], triage: ['Triage', 'Bob is triaging it'], build: ['Build', 'Bob is building it'],
  review: ['Review', 'Bob is reviewing it'], revise: ['Review', 'Bob is making changes'],
};

/** `runs`: this item's, newest first. `on`: the workflows its target has turned on. */
export function statusOf(issue: Issue | null, pull: Pull | null, runs: Run[], on: Workflow[]): Status {
  if (pull?.merged) return { turn: 'done', stage: 'Done', text: 'Merged' };
  if (pull ? pull.closed && issue?.closed !== false : issue?.closed) return { turn: 'done', stage: 'Done', text: 'Closed' };
  const active = runs.find(isActive);
  if (active) return { turn: 'bob', stage: DOING[active.workflow][0], text: DOING[active.workflow][1] };
  const failed = runs[0] && !['success', 'cancelled', 'skipped'].includes(runs[0].conclusion ?? '');
  const next = (workflow: Workflow, stage: Stage, text: string): Status =>
    on.includes(workflow) ? { turn: 'bob', stage, text } : { turn: 'you', stage, text: `Bob's ${workflow} step is turned off for this repository` };
  const labels = pull?.labels ?? issue?.labels ?? [];

  if (pull?.closed) return { turn: 'you', stage: 'Build', text: 'Its pull request was closed without merging' };
  if (pull) {
    if (labels.includes('needs-person')) return { turn: 'you', stage: 'Decide', text: 'Its checks still fail after two repairs' };
    if (failed) return { turn: 'you', stage: 'Decide', text: "Bob's last run did not finish" };
    const asked = pull.reviews.findLast((review) => review.state === 'CHANGES_REQUESTED');
    if (asked && !runs.some((run) => run.workflow === 'revise' && run.started > asked.at)) return next('revise', 'Review', 'Bob makes the requested changes next');
    if (['FAILURE', 'ERROR'].includes(pull.checks ?? '')) return next('revise', 'Review', 'Its checks failed, and Bob repairs them next');
    if (['PENDING', 'EXPECTED'].includes(pull.checks ?? '')) return { turn: 'bob', stage: 'Review', text: 'Its checks are running' };
    if (pull.reviews.some((review) => review.author === BOT)) return { turn: 'you', stage: 'Decide', text: 'Bob reviewed it. Merge it or ask for changes' };
    return next('review', 'Review', 'Bob reviews it next');
  }
  if (failed) return { turn: 'you', stage: runs[0].workflow === 'build' ? 'Build' : 'Triage', text: "Bob's last run did not finish" };
  if (labels.includes('needs-info')) return { turn: 'you', stage: 'Triage', text: 'Bob asked for details' };
  if (issue!.assignees.includes(ACCOUNT) || labels.includes('ready-to-build'))
    return runs[0]?.workflow === 'build' ? { turn: 'you', stage: 'Build', text: 'Bob did not open a pull request. Read his comment' } : next('build', 'Build', 'Bob builds it next');
  if (!labels.length && issue!.trusted && !runs.length && on.includes('triage')) return { turn: 'bob', stage: 'Triage', text: 'Bob triages it next' };
  return { turn: 'you', stage: 'Assign', text: 'Assign it to Bob to have it built', assign: true };
}

/** An issue and the pull request that closes it are one item. Pull requests Bob has nothing to do with are left out. */
export function itemsOf({ repo, workflows }: Target, issues: Issue[], pulls: Pull[], allRuns: Run[]): Item[] {
  const runs = allRuns.filter((run) => run.repo === repo && run.number !== null);
  const relevant = pulls.filter((pull) => pull.labels.includes('factory') || runs.some((run) => run.number === pull.number));
  const newest = relevant.toSorted((a, b) => Number(a.closed) - Number(b.closed) || b.number - a.number); // open and merged ones first
  const pullOf = (issue: Issue) => newest.find((pull) => closes(pull.body) === issue.number) ?? null;
  const make = (issue: Issue | null, pull: Pull | null): Item => {
    const mine = runs.filter((run) => [issue?.number, pull?.number].includes(run.number!));
    return { repo, issue, pull, runs: mine, status: statusOf(issue, pull, mine, workflows) };
  };
  return [
    ...issues.map((issue) => make(issue, pullOf(issue))),
    ...relevant.filter((pull) => !issues.some((issue) => issue.number === closes(pull.body))).map((pull) => make(null, pull)),
  ];
}

/** What happened to an item, oldest first. */
export type Event = { at: string; text: string; url: string; run?: Run };
const RUN: Record<Workflow, string> = { 'bug-hunt': 'Hunt for bugs', triage: 'Triage', build: 'Build', review: 'Review', revise: 'Changes' };
export function storyOf({ issue, pull, runs }: Item): Event[] {
  const events: Event[] = runs.map((run) => ({ at: run.started, text: RUN[run.workflow], url: run.url, run }));
  if (issue) events.push({ at: issue.created, text: `${issue.author} filed the issue`, url: issue.url });
  if (pull) {
    events.push({ at: pull.created, text: `${pull.author} opened pull request #${pull.number}`, url: pull.url });
    for (const { author, state, at, url } of pull.reviews) events.push({ at, text: `${author} ${{ APPROVED: 'approved it', CHANGES_REQUESTED: 'asked for changes' }[state] ?? 'reviewed it'}`, url });
    if (pull.merged) events.push({ at: pull.merged, text: 'Merged', url: pull.url });
  }
  return events.sort((a, b) => a.at.localeCompare(b.at));
}

export const numberOf = (item: Item) => (item.issue ?? item.pull)!.number;
export const titleOf = (item: Item) => (item.issue ?? item.pull)!.title.replace(/^\[factory\] /, '');
export const updatedOf = (item: Item) => [item.issue?.updated, item.pull?.updated, item.runs[0]?.ended].filter((at) => at !== undefined).sort().at(-1)!;

export function duration(from: string, to: string | number) {
  const minutes = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
export function ago(at: string, now = Date.now()) {
  const minutes = Math.round((now - new Date(at).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / 1440)} days ago`;
}

export type Setup = { isPrivate: boolean; hasIssues: boolean; missing: string[]; assignable: boolean; own: { id: number; name: string; state: string }[] };
export type Check = { ok: boolean; text: string; fix?: 'labels' | 'settings' | 'app' | 'access' | 'actions' };
/** The router's last finished run, or null if there is none. */
export type LastCheck = { at: string; url: string; errors: string[]; checked: string[] } | null;

export function checksOf(repo: string, setup: Setup, last: LastCheck): Check[] {
  const said = last?.errors.find((error) => error.startsWith(`${repo}: `))?.slice(repo.length + 2);
  const active = setup.own.filter((workflow) => workflow.state === 'active').length;
  return [
    setup.isPrivate ? { ok: false, text: 'It is private. The factory only works on public repositories', fix: 'settings' } : { ok: true, text: 'It is public' },
    setup.hasIssues ? { ok: true, text: 'Issues are on' } : { ok: false, text: 'Issues are off', fix: 'settings' },
    setup.assignable ? { ok: true, text: `${ACCOUNT} can be assigned` } : { ok: false, text: `Invite ${ACCOUNT}, so that people can assign it`, fix: 'access' },
    setup.missing.length ? { ok: false, text: `Labels are missing: ${setup.missing.join(', ')}`, fix: 'labels' } : { ok: true, text: 'It has all the labels' },
    said ? { ok: false, text: `The last check failed: ${said}`, ...(said.includes('not installed') && { fix: 'app' }) } : last?.checked.includes(repo) ? { ok: true, text: 'The factory can reach it' } : { ok: false, text: 'The factory has not looked at it yet. Press Check now on Home' },
    active ? { ok: true, text: `${active} of its own workflows ${active === 1 ? 'is' : 'are'} on` } : { ok: false, text: 'None of its own workflows is on, so nothing tests what Bob builds', fix: 'actions' },
  ];
}

const median = (values: number[]) => { const sorted = values.toSorted((a, b) => a - b), half = sorted.length >> 1; return !sorted.length ? null : sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2; };
const minutes = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 60_000;

export type RunNumbers = { repo: string; workflow: Workflow; runs: number; succeeded: number; time: number | null; cost: number; costed: number };
/** Finished runs by repository and workflow. A cancelled run says nothing about Bob, but it can cost. */
export function runNumbers(runs: Run[], costs: Map<number, number | null>): RunNumbers[] {
  const groups = Map.groupBy(runs.filter((run) => !isActive(run)), (run) => `${run.repo} ${WORKFLOWS.indexOf(run.workflow)}`);
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([, group]) => {
    const counted = group.filter((run) => !['cancelled', 'skipped'].includes(run.conclusion ?? ''));
    const good = counted.filter((run) => run.conclusion === 'success');
    const known = group.flatMap((run) => costs.get(run.id) ?? []);
    return { repo: group[0].repo, workflow: group[0].workflow, runs: counted.length, succeeded: good.length, time: median(good.map((run) => minutes(run.started, run.ended))), cost: known.reduce((a, b) => a + b, 0), costed: known.length };
  });
}

export type PullNumbers = { repo: string; opened: number; merged: number; closed: number; time: number | null; repairs: number };
/** Bob's pull requests by repository. Time runs from the issue, or the pull request without one, to the merge. */
export function pullNumbers(repo: string, items: Item[], since: string): PullNumbers {
  const bobs = items.filter((item) => item.repo === repo && item.pull?.labels.includes('factory')).map((item) => ({ ...item.pull!, from: item.issue?.created ?? item.pull!.created }));
  const merged = bobs.filter((pull) => pull.merged && pull.merged >= since);
  const opened = bobs.filter((pull) => pull.created >= since);
  return {
    repo, opened: opened.length, merged: merged.length, closed: bobs.filter((pull) => pull.closed && pull.updated >= since).length, time: median(merged.map((pull) => minutes(pull.from, pull.merged!))),
    repairs: opened.reduce((sum, pull) => sum + pull.labels.filter((label) => label.startsWith('repair-')).length, 0),
  };
}
export const span = (value: number | null) => (value === null ? '—' : value < 60 ? `${Math.round(value)} min` : value < 48 * 60 ? `${(value / 60).toFixed(1)} h` : `${(value / 1440).toFixed(1)} days`);
