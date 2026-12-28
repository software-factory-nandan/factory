// Sign-in with a GitHub account: GitHub sends the person back with a code, and the function in webhook/ swaps it for a
// token, because that takes a secret and a page cannot keep one. See specs/web-client.md → Sign-in.
import { CLIENT_ID, EXCHANGE } from './factory.ts';
import { signIn, signOut } from './github.ts';

const KEY = 'factory-sign-in';
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

/** Goes to GitHub. The state and the verifier stay in this tab, so only a sign-in that started here can finish here. */
export async function goToGitHub() {
  const left = { state: random(), verifier: random(), hash: location.hash };
  sessionStorage.setItem(KEY, JSON.stringify(left));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(left.verifier))));
  location.assign(`https://github.com/login/oauth/authorize?${new URLSearchParams({
    client_id: CLIENT_ID, redirect_uri: location.origin + location.pathname, state: left.state,
    code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account',
  })}`);
}

/** On the way back from GitHub: finishes the sign-in, and returns to the page the person was on. */
function comeBack() {
  const query = new URLSearchParams(location.search);
  const code = query.get('code');
  if (!code && !query.has('error')) return undefined;
  const left = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as { state?: string; verifier?: string; hash?: string };
  sessionStorage.removeItem(KEY);
  history.replaceState(null, '', location.pathname + (left.hash ?? ''));
  return finish(code, !!left.state && query.get('state') === left.state, left.verifier).catch((e: Error) => signOut(e.message));
}
async function finish(code: string | null, ours: boolean, verifier?: string) {
  if (!code) throw new Error('GitHub did not let you in, or you cancelled.');
  if (!ours) throw new Error('This sign-in did not start in this tab. Try again.');
  const answer = await fetch(EXCHANGE, { method: 'POST', body: JSON.stringify({ code, verifier }) })
    .catch(() => { throw new Error('The sign-in function did not answer. Try again.'); });
  const { token } = await answer.json().catch(() => ({})) as { token?: string };
  if (!token) throw new Error('GitHub did not accept the sign-in. Try again.');
  await signIn(token);
}
/** The sign-in that this page load finishes, if any. */
export const arriving = comeBack();
