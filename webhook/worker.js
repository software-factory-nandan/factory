// GitHub's App calls this when something happens in a repository. It starts the right workflow, and stores nothing.
// Secrets: WEBHOOK_SECRET (the App's), GITHUB_TOKEN (may only start the factory's workflows). See specs/README.md.
const TEAM = ['OWNER', 'MEMBER', 'COLLABORATOR'];

// Which workflow an event starts, if any.
export function route(event, payload, { ACCOUNT, APP }) {
  const { action, sender, issue, comment, review, repository } = payload;
  const pull = payload.pull_request;
  const bobs = (item) => item.user.login === APP;
  const team = (item) => sender.type === 'User' && TEAM.includes(item.author_association);
  const mentions = (item) => new RegExp(`(?<![\\w/-])@${ACCOUNT}(?![\\w-])`, 'i').test(item.body ?? '');

  if (event === 'issues' && action === 'opened' && team(issue)) return { workflow: 'triager', number: issue.number };
  if (event === 'issues' && action === 'assigned' && payload.assignee.login === ACCOUNT) return { workflow: 'builder', number: issue.number };

  if (event === 'pull_request') {
    if (pull.head.repo?.full_name !== repository.full_name) return; // Bob runs the code, so never that of a fork
    if (action === 'opened' && bobs(pull)) return { workflow: 'reviewer', number: pull.number };
    if (action === 'review_requested' && payload.requested_reviewer?.login === ACCOUNT) return { workflow: 'reviewer', number: pull.number };
  }

  // Bob answers on any issue, but only on the pull requests he opened.
  if (event === 'issue_comment' && action === 'created' && team(comment) && mentions(comment) && (!issue.pull_request || bobs(issue)))
    return { workflow: 'fixer', number: issue.number, reason: comment.html_url };
  if (event === 'pull_request_review_comment' && action === 'created' && team(comment) && mentions(comment) && bobs(pull))
    return { workflow: 'fixer', number: pull.number, reason: comment.html_url };
  if (event === 'pull_request_review' && action === 'submitted' && team(review) && review.state === 'changes_requested' && bobs(pull))
    return { workflow: 'fixer', number: pull.number, reason: review.html_url };
}

const bytes = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));

async function signed(body, header, secret) {
  if (!secret || !/^sha256=[0-9a-f]{64}$/.test(header ?? '')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, bytes(header.slice(7)), body);
}

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return new Response('Only GitHub calls this.', { status: 405 });
    const body = await request.arrayBuffer();
    if (!(await signed(body, request.headers.get('x-hub-signature-256'), env.WEBHOOK_SECRET))) return new Response('Bad signature', { status: 401 });

    const payload = JSON.parse(new TextDecoder().decode(body));
    const owner = payload.repository?.owner.login;
    if (!env.ALLOWED_OWNERS.split(' ').includes(owner)) return new Response('This account may not use the factory');
    const start = route(request.headers.get('x-github-event'), payload, env);
    if (!start) return new Response('Nothing to do');

    const { workflow, number, reason } = start;
    const answer = await fetch(`https://api.github.com/repos/${env.FACTORY}/actions/workflows/${workflow}.lock.yml/dispatches`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'factory-webhook' },
      body: JSON.stringify({ ref: 'main', inputs: { owner, repo: payload.repository.name, number: `${number}`, ...(reason && { reason }) } }),
    });
    // GitHub shows this answer in the App's list of deliveries, where it can be sent again.
    return answer.ok ? new Response(`Started ${workflow}`) : new Response(`GitHub answered ${answer.status}`, { status: 502 });
  },
};
