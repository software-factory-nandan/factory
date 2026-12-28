// What the factory should start next. Pure: it gets what GitHub says now and returns actions, so it can be tested
// without GitHub. Nothing is stored: each run's name holds the key of what started it, and that is how we know what
// has been handled.

export const MAX_BUILDS = 3;
export const MAX_REPAIRS = 2;
export const READY = 'ready-to-build';
export const HANDED_OVER = 'needs-person';

const WRITERS = ['admin', 'maintain', 'write'];
const ACTIVE = ['queued', 'in_progress', 'waiting', 'requested', 'pending'];

/** The work item a factory pull request closes: an issue in the same repository. */
export function itemOf(body) {
  const match = /\bCloses #(\d+)\b/i.exec(body ?? '');
  return match ? Number(match[1]) : null;
}

/**
 * What people wrote to the factory's account on a pull request. A line comment counts as the review it belongs to, so
 * the answer covers all of that review. A review that requests changes is answered anyway.
 */
export function mentionsOf(account, comments, reviews, lineComments) {
  const name = new RegExp(`(?<![\\w@/.-])@${account}(?![\\w/-])`, 'i');
  const asks = ({ user, body }) =>
    user && user.type !== 'Bot' && name.test((body ?? '').replace(/```[^]*?(```|(?![^]))|`[^`\n]*`|^ {0,3}>.*$/gm, ''));
  const inLines = new Set(lineComments.filter(asks).map((comment) => comment.pull_request_review_id));
  return [
    ...comments.filter(asks).map(({ id, user }) => ({ key: `comment-${id}`, login: user.login })),
    ...reviews
      .filter((review) => review.user && ['COMMENTED', 'APPROVED'].includes(review.state) && (asks(review) || inLines.has(review.id)))
      .map(({ id, user }) => ({ key: `mention-${id}`, login: user.login })),
  ];
}

/** Run names look like "respond owner/repo #12 review-345"; see `run-name` in each worker. */
export function parseRun({ title, status }) {
  const match = /^(triage|build|review|respond) (\S+) #(\d+) (\S+)$/.exec(title ?? '');
  return match && { worker: match[1], repo: match[2], number: Number(match[3]), key: match[4], active: ACTIVE.includes(status) };
}

/**
 * state = {
 *   targets,
 *   issues: [{ repo, number, labels, author, approval | null }],
 *             author: the permission of who opened it; approval: the newest ready-to-build label or assignment to
 *             the factory's account, { id, by: 'label' | 'assign', permission }
 *   pulls:  [{ repo, private, number, body, draft, sha, labels, ci: 'pending' | 'passed' | 'failed',
 *              asked: { id, permission } | null,                  the open request for a review by the factory's account
 *              mentions: [{ key, login, permission }],            see mentionsOf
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
    const on = runs.filter((run) => run.repo === pull.repo && run.number === pull.number && ['review', 'respond'].includes(run.worker));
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

    // The limit stops the factory from repairing its own work forever. A person who writes to it can always go on.
    const repairs = on.filter((run) => run.worker === 'respond' && /^(review|ci)-/.test(run.key)).length;
    const mention = pull.mentions.find(({ key, permission }) => WRITERS.includes(permission) && !seen('respond', pull.repo, pull.number, key));
    const asked = WRITERS.includes(pull.asked?.permission) ? `asked-${pull.asked.id}` : null;
    const answered = asked && seen('review', pull.repo, pull.number, asked);
    if (answered) actions.push({ do: 'clear-request', repo: pull.repo, number: pull.number }); // so it can be asked again

    if (mention) {
      start('respond', pull.repo, pull.number, mention.key, { reason: `${mention.key.replace('-', ' ')} by ${mention.login}` });
    } else if (repair && repairs < MAX_REPAIRS) {
      start('respond', pull.repo, pull.number, repair.key, { reason: repair.reason, ...(repair.reviewer && { reviewer: repair.reviewer }) });
    } else if (asked && !answered) {
      start('review', pull.repo, pull.number, asked);
    } else if (repair) {
      const item = itemOf(pull.body);
      const labels = state.issues.find((issue) => issue.repo === pull.repo && issue.number === item)?.labels ?? [];
      if (item && !labels.includes(HANDED_OVER)) {
        actions.push({ do: 'hand-over', item, repo: pull.repo, number: pull.number, reason: repair.reason });
      }
    } else if (!pull.draft && pull.ci !== 'failed' && !on.some((run) => run.worker === 'review')) {
      start('review', pull.repo, pull.number, 'ready');
    }
  }

  let building = runs.filter((run) => run.worker === 'build' && run.active).length;
  for (const issue of [...state.issues].sort((a, b) => a.number - b.number)) {
    const { repo } = issue;
    if (!targets.has(repo) || isPrivate.has(repo)) continue;
    if (!issue.approval) {
      // Anyone can open an issue on a public repository, and every run costs Bobcoins.
      if (WRITERS.includes(issue.author) && !seen('triage', repo, issue.number, 'opened')) start('triage', repo, issue.number, 'opened');
      continue;
    }
    const { id, by, permission } = issue.approval;
    const refuse = (reason) => actions.push({ do: 'refuse', repo, item: issue.number, by, reason });
    const mine = runs.filter((run) => run.worker === 'build' && run.repo === repo && run.number === issue.number);
    const key = `${by}-${id}`;

    // GitHub's ids only grow. An older label must not start a build because a newer assignment was taken away.
    if (mine.some((run) => run.active || Number(run.key.split('-')[1]) >= id)) continue;
    if (!WRITERS.includes(permission)) refuse('the person who asked for it does not have write access');
    else {
      const open = state.pulls.find((pull) => pull.repo === repo && itemOf(pull.body) === issue.number);
      if (open) refuse(`it already has an open pull request: #${open.number}`);
      else if (building < MAX_BUILDS) {
        start('build', repo, issue.number, key);
        building++;
      }
    }
  }
  return actions;
}
