// Sign-in: the factory's floor, and a panel with GitHub's sign-in. See specs/web-client.md → Sign-in.
import { useEffect, useState } from 'react';
import { Button, InlineNotification } from '@carbon/react';
import { LogoGithub } from '@carbon/icons-react';
import { whySignedOut } from '../lib/github.ts';
import { useThemeSetting } from '../lib/hooks.ts';
import { arriving, goToGitHub } from '../lib/signIn.ts';
import { Logo } from '../components/parts.tsx';
import artDark from './sign-in-art-dark.svg';
import artLight from './sign-in-art-light.svg';

export function SignIn() {
  const { theme } = useThemeSetting();
  const [busy, setBusy] = useState(!!arriving);
  useEffect(() => { void arriving?.then(() => setBusy(false)); }, []);
  const problem = whySignedOut();
  return (
    <main className="sign-in">
      <img className="sign-in__art" src={theme === 'g100' ? artDark : artLight} alt="" />
      <div className="sign-in__panel">
        <div className="sign-in__brand"><Logo size={24} /><span>Software <b>Factory</b></span></div>
        <div className="sign-in__body">
          <h1 className="cds--type-heading-05">Sign in</h1>
          <p className="cds--type-body-01 sign-in__lede">What you can do here is what GitHub lets you do in the factory's repository.</p>
          {problem && !busy && <InlineNotification kind="error" title="Not signed in" subtitle={problem} lowContrast hideCloseButton />}
          <Button size="lg" className="sign-in__go" renderIcon={LogoGithub} disabled={busy} onClick={() => { setBusy(true); void goToGitHub(); }}>
            {busy ? 'Signing in' : 'Sign in with GitHub'}
          </Button>
        </div>
      </div>
    </main>
  );
}
