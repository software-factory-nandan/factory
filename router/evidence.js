// Writes down what a repair must answer: the one review or comment the router accepted, or the logs of failed jobs. gh-aw
// keeps the agent from reading most of this itself, because it does not trust bots' line comments or any CI log. This
// passes on only what the router's key names; everything else the agent reads still goes through gh-aw's filter.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const LOG_LINES = 300;
const FAILED = ['failure', 'timed_out'];

const quote = (text) => (text || '(empty)').split('\n').map((line) => `> ${line}`).join('\n');

/** The review and its line comments. A comment that answers one of the factory's own is shown with that one. */
export function reviewText(review, comments, own) {
  const byId = new Map(comments.map((comment) => [comment.id, comment]));
  const mine = comments.filter((comment) => comment.pull_request_review_id === review.id);
  const parts = mine.map((comment) => {
    const thread = comment.in_reply_to_id ?? comment.id;
    const first = byId.get(comment.in_reply_to_id);
    const line = comment.line ?? comment.original_line;
    return [
      `## ${comment.path}${line ? `:${line}` : ''} (reply to comment ${thread})`,
      `\`\`\`diff\n${comment.diff_hunk}\n\`\`\``,
      ...(first?.user?.login === own ? [`Answers this comment by the factory:\n\n${quote(first.body)}`] : []),
      quote(comment.body),
    ].join('\n\n');
  });
  return [`# Review ${review.id} by ${review.user.login}`, quote(review.body), ...parts].join('\n\n');
}

/** The end of a failed job's log, where the error is. */
export function logText(name, log) {
  const lines = log.replace(/\x1b\[[0-9;]*m/g, '').replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /gm, '').trimEnd().split('\n');
  const cut = lines.length > LOG_LINES ? `(the last ${LOG_LINES} of ${lines.length} lines)\n\n` : '';
  return `# Failed job: ${name}\n\n${cut}${quote(lines.slice(-LOG_LINES).join('\n'))}`;
}

async function main() {
  const { GITHUB_TOKEN, REPO, NUMBER, KEY, APP_LOGIN, OUT } = process.env;
  const get = async (path) => {
    const response = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
      headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
    return response;
  };
  const all = async (path, pick = (page) => page) => {
    const items = [];
    for (let page = 1; ; page++) {
      const batch = pick(await (await get(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`)).json());
      items.push(...batch);
      if (batch.length < 100) return items;
    }
  };

  const [, kind, id] = /^(review|mention|comment|ci)-([0-9a-f]+)$/.exec(KEY) ?? [];
  let text;
  if (kind === 'comment') {
    const comment = await (await get(`issues/comments/${id}`)).json();
    if (!comment.issue_url.endsWith(`/${REPO}/issues/${NUMBER}`)) throw new Error(`Comment ${id} is not on #${NUMBER}`);
    text = `# Comment ${id} by ${comment.user.login}\n\n${quote(comment.body)}`;
  } else if (kind === 'review' || kind === 'mention') {
    const review = await (await get(`pulls/${NUMBER}/reviews/${id}`)).json();
    text = reviewText(review, await all(`pulls/${NUMBER}/comments`), APP_LOGIN);
  } else if (kind === 'ci') {
    const checks = await all(`commits/${id}/check-runs?filter=latest`, (page) => page.check_runs);
    const failed = checks.filter((check) => FAILED.includes(check.conclusion));
    if (!failed.length) throw new Error(`No failed check on ${id}`);
    text = (await Promise.all(failed.map(async (check) =>
      check.app?.slug === 'github-actions' // only its checks are jobs with a log
        ? logText(check.name, await (await get(`actions/jobs/${check.id}/logs`)).text())
        : `# Failed check: ${check.name}\n\nIts log is not on GitHub: ${check.details_url}`,
    ))).join('\n\n');
  } else throw new Error(`Not a review, comment or CI key: ${KEY}`);
  writeFileSync(OUT, `${text}\n`);
  console.log(`Wrote ${text.split('\n').length} lines for ${KEY}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
