// GitHub's App calls this when something happens in a repository. It starts the right workflow. The web client calls
// /sign-in to finish a sign-in. It stores nothing. See specs/README.md, and specs/web-client.md → Sign-in.
// Secrets: WEBHOOK_SECRET (the App's), GITHUB_TOKEN (may only start the factory's workflows), CLIENT_SECRET (the sign-in App's).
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

// Whose repositories may use the factory: settings.json, as it is on GitHub now.
async function mayUse(owner, env) {
  const answer = await fetch(`https://api.github.com/repos/${env.FACTORY}/contents/settings.json`, {
    headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github.raw+json', 'user-agent': 'factory-webhook' },
  });
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status} for the settings`);
  return (await answer.json()).owners.some((name) => name.toLowerCase() === owner.toLowerCase());
}

const bytes = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));

async function signed(body, header, secret) {
  if (!secret || !/^sha256=[0-9a-f]{64}$/.test(header ?? '')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, bytes(header.slice(7)), body);
}

// Swaps the code that GitHub gave the web client for that person's token. Only GitHub's answer decides who gets one.
async function signIn(request, env) {
  const origin = request.headers.get('origin');
  if (!env.CLIENTS.split(' ').includes(origin)) return new Response('Only the web client calls this.', { status: 403 });
  const headers = { 'access-control-allow-origin': origin, 'cache-control': 'no-store' };
  if (request.method !== 'POST') return new Response(null, { status: 405, headers });
  const { code, verifier } = await request.json().catch(() => ({}));
  if (typeof code !== 'string' || typeof verifier !== 'string') return Response.json({}, { status: 400, headers });
  const answer = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'factory-webhook' },
    body: JSON.stringify({ client_id: env.CLIENT_ID, client_secret: env.CLIENT_SECRET, code, code_verifier: verifier }),
  });
  const { access_token: token } = await answer.json().catch(() => ({}));
  return Response.json({ token }, { status: token ? 200 : 401, headers });
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/sign-in') return signIn(request, env);
    if (request.method !== 'POST') return new Response('Only GitHub calls this.', { status: 405 });
    const body = await request.arrayBuffer();
    if (!(await signed(body, request.headers.get('x-hub-signature-256'), env.WEBHOOK_SECRET))) return new Response('Bad signature', { status: 401 });

    const payload = JSON.parse(new TextDecoder().decode(body));
    const owner = payload.repository?.owner.login;
    const start = owner && route(request.headers.get('x-github-event'), payload, env);
    if (!start) return new Response('Nothing to do');
    try {
      if (!(await mayUse(owner, env))) return new Response('This account may not use the factory');
    } catch (e) { return new Response(e.message, { status: 502 }); }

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
