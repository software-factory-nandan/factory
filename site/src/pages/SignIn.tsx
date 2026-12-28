import { Button, Form, Link, ListItem, PasswordInput, Stack, UnorderedList } from '@carbon/react';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { signIn } from '../github';
import { ACCOUNT } from '../model';
import { Problem } from '../ui';

const NEW = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Factory client', expires_in: '30', issues: 'write', actions: 'write', contents: 'write', pull_requests: 'write', secrets: 'read' })}`;

export function SignIn({ reason, done }: { reason: Error | null; done: () => void }) {
  const [value, setValue] = useState('');
  const enter = useMutation({ mutationFn: () => signIn(value.trim()), onSuccess: done });
  return (
    <div className="sign-in">
      <Form onSubmit={(event) => { event.preventDefault(); if (value.trim()) enter.mutate(); }}>
        <Stack gap={6}>
          <h1>Sign in to the factory</h1>
          <p>Use a GitHub token of <strong>{ACCOUNT}</strong>. <Link inline href={NEW} target="_blank" rel="noreferrer">Create one</Link> with:</p>
          <UnorderedList nested={false} className="inset">
            <ListItem>Repository: factory</ListItem>
            <ListItem>Issues: read and write</ListItem>
            <ListItem>Actions: read and write</ListItem>
            <ListItem>To change targets, also Contents and Pull requests: read and write, and Secrets: read (their names only)</ListItem>
          </UnorderedList>
          <PasswordInput id="token" labelText="Token" helperText="Kept in this tab only, and gone when you close it." autoComplete="off" value={value} onChange={(event) => setValue(event.target.value)} />
          <Problem error={enter.error ?? reason} title="Not signed in" />
          <Button type="submit" disabled={!value.trim() || enter.isPending}>{enter.isPending ? 'Checking…' : 'Sign in'}</Button>
        </Stack>
      </Form>
    </div>
  );
}
