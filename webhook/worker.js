// Rings the factory's doorbell: GitHub calls this when something happens in a target, and it starts route.yml.
// Secrets: WEBHOOK_SECRET (the App's), GITHUB_TOKEN (Actions: write on the factory only). See specs/factory.md.
const DUE = {
  issues: ['opened', 'assigned', 'unassigned', 'labeled', 'unlabeled'],
  issue_comment: ['created', 'edited'],
  pull_request: ['opened', 'review_requested', 'synchronize'],
  pull_request_review: ['submitted'],
  pull_request_review_comment: ['created', 'edited'],
  check_suite: ['completed'],
};

const bytes = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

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

    const { action } = JSON.parse(new TextDecoder().decode(body));
    if (!DUE[request.headers.get('x-github-event')]?.includes(action)) return new Response('Nothing to do');

    const started = await fetch(`https://api.github.com/repos/${env.FACTORY}/actions/workflows/route.yml/dispatches`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'factory-webhook' },
      body: JSON.stringify({ ref: 'main' }),
    });
    // GitHub shows this answer in the App's list of deliveries.
    return started.ok ? new Response('Started') : new Response(`GitHub answered ${started.status}`, { status: 502 });
  },
};
