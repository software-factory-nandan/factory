// Sign-in: the factory's floor, and a panel for a GitHub token. See specs/web-client.md → Sign-in.
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Button, InlineNotification, Link, PasswordInput } from '@carbon/react';
import { Launch } from '@carbon/icons-react';
import { ACCOUNT } from '../lib/factory.ts';
import { signIn, whySignedOut } from '../lib/github.ts';
import { useThemeSetting } from '../lib/hooks.ts';
import { Logo } from '../components/parts.tsx';
import artDark from './sign-in-art-dark.svg';
import artLight from './sign-in-art-light.svg';

const NEW_TOKEN = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Factory web client', target_name: ACCOUNT, expires_in: '30', actions: 'write' })}`;

export function SignIn() {
  const { theme } = useThemeSetting();
  const [value, setValue] = useState('');
  const enter = useMutation({ mutationFn: () => signIn(value.trim()) });
  const problem = enter.error?.message ?? whySignedOut();
  return (
    <main className="sign-in">
      <img className="sign-in__art" src={theme === 'g100' ? artDark : artLight} alt="" />
      <div className="sign-in__panel">
        <div className="sign-in__brand"><Logo size={24} /><span>Software <b>Factory</b></span></div>
        <form className="sign-in__body" onSubmit={(e) => { e.preventDefault(); if (value.trim()) enter.mutate(); }}>
          <h1 className="cds--type-heading-05">Sign in</h1>
          <p className="cds--type-body-01 sign-in__lede">
            Use a GitHub token of <b>{ACCOUNT}</b> for the <b>factory</b> repository only, with Actions: read and write.
          </p>
          <PasswordInput id="token" size="lg" labelText="GitHub token" helperText="Kept in this tab only, and gone when you close it." autoComplete="off"
            value={value} onChange={(e) => setValue(e.target.value)} />
          {problem && <InlineNotification kind="error" title="Not signed in" subtitle={problem} lowContrast hideCloseButton />}
          <Button type="submit" size="lg" className="sign-in__go" disabled={!value.trim() || enter.isPending}>{enter.isPending ? 'Checking the token' : 'Sign in'}</Button>
          <Link href={NEW_TOKEN} target="_blank" rel="noreferrer" renderIcon={Launch}>Create a token on GitHub</Link>
        </form>
      </div>
    </main>
  );
}
