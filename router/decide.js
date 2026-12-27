// What the factory should start next. Pure: it gets what GitHub says now and returns actions, so it can be tested
// without GitHub. Nothing is stored: each run's name holds the key of what started it, and that is how we know what
// has been handled.

export const MAX_BUILDS = 3;
export const MAX_REPAIRS = 2;
export const READY = 'ready-to-build';
export const HANDED_OVER = 'needs-person';

const WRITERS = ['admin', 'maintain', 'write'];
const ACTIVE = ['queued', 'in_progress', 'waiting', 'requested', 'pending'];

/** The target an issue names, from the issue form's "Target repository" field. */
export function targetOf(body) {
  return /^### Target repository\s+([\w.-]+\/[\w.-]+)\s*$/m.exec(body ?? '')?.[1] ?? null;
}

/** The work item a factory pull request closes. */
export function itemOf(body, factory) {
  const escaped = factory.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`\\bCloses ${escaped}#(\\d+)\\b`, 'i').exec(body ?? '');
  return match ? Number(match[1]) : null;
}

/** Run names look like "respond owner/repo #12 review-345"; see `run-name` in each worker. */
export function parseRun({ title, status }) {
  const match = /^(build|review|respond) (\S+) #(\d+) (\S+)$/.exec(title ?? '');
  return match && { worker: match[1], repo: match[2], number: Number(match[3]), key: match[4], active: ACTIVE.includes(status) };
}

/**
 * state = {
 *   factory, targets,
 *   issues: [{ number, body, labels, approval: { id, permission } | null }],   approval: the newest ready-to-build label
 *   pulls:  [{ repo, private, number, body, draft, sha, labels, ci: 'pending' | 'passed' | 'failed',
 *              reviews: [{ id, state, login, permission, own }] }],             each reviewer's newest decision, people
 *                                                                               first; own: by the factory's reviewer
 *   runs:   [{ title, status }],
 *   privateRepos: [repo],
 * }
 */
export function decide(state) {
  const actions = [];
  const runs = state.runs.map(parseRun).filter(Boolean);
  const targets = new Map(state.targets.map((target) => [target.repo, target]));
  const isPrivate = new Set(state.privateRepos);
  const seen = (worker, repo, number, key) =>
    runs.some((run) => run.worker === worker && run.repo === repo && run.number === number && run.key === key);
  const start = (worker, repo, number, key, extra = {}) => actions.push({ do: 'start', worker, repo, number, key, ...extra });

  for (const pull of state.pulls) {
    if (!targets.has(pull.repo) || isPrivate.has(pull.repo)) continue;
    const on = runs.filter((run) => run.repo === pull.repo && run.number === pull.number && run.worker !== 'build');
    if (on.some((run) => run.active)) continue; // one thing at a time on a pull request

    const review = pull.reviews.find(
      ({ id, state, own, permission }) =>
        state === 'CHANGES_REQUESTED' && (own || WRITERS.includes(permission)) && !seen('respond', pull.repo, pull.number, `review-${id}`),
    );
    const repair =
      review
        ? { key: `review-${review.id}`, reason: `review ${review.id} by ${review.login}`, ...(!review.own && { reviewer: review.login }) }
        : pull.ci === 'failed' && !seen('respond', pull.repo, pull.number, `ci-${pull.sha}`)
          ? { key: `ci-${pull.sha}`, reason: `failed CI on ${pull.sha}` }
          : null;

    if (repair) {
      if (on.filter((run) => run.worker === 'respond').length < MAX_REPAIRS) {
        start('respond', pull.repo, pull.number, repair.key, { reason: repair.reason, ...(repair.reviewer && { reviewer: repair.reviewer }) });
      } else {
        const item = itemOf(pull.body, state.factory);
        const labels = state.issues.find((issue) => issue.number === item)?.labels ?? [];
        if (item && !labels.includes(HANDED_OVER)) {
          actions.push({ do: 'hand-over', item, repo: pull.repo, number: pull.number, reason: repair.reason });
        }
      }
    } else if (!pull.draft && pull.ci !== 'failed' && !on.some((run) => run.worker === 'review')) {
      start('review', pull.repo, pull.number, 'ready');
    }
  }

  let building = runs.filter((run) => run.worker === 'build' && run.active).length;
  for (const issue of [...state.issues].sort((a, b) => a.number - b.number)) {
    if (!issue.labels.includes(READY) || !issue.approval) continue;
    const refuse = (reason) => actions.push({ do: 'refuse', item: issue.number, reason });
    const repo = targetOf(issue.body);
    const mine = runs.filter((run) => run.worker === 'build' && run.number === issue.number);
    const key = `label-${issue.approval.id}`;

    if (mine.some((run) => run.key === key || run.active)) continue;
    if (!WRITERS.includes(issue.approval.permission)) refuse('the person who added the label does not have write access');
    else if (!repo) refuse('the issue does not name a target repository');
    else if (!targets.has(repo)) refuse(`\`${repo}\` is not in targets.json`);
    else if (isPrivate.has(repo)) refuse(`\`${repo}\` is private, and this factory's logs are public`);
    else {
      const open = state.pulls.find((pull) => itemOf(pull.body, state.factory) === issue.number);
      if (open) refuse(`it already has an open pull request: ${open.repo}#${open.number}`);
      else if (building < MAX_BUILDS) {
        start('build', repo, issue.number, key);
        building++;
      }
    }
  }
  return actions;
}
