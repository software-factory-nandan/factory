// A saved change to a workflow: what its checks say, and the choice to put it live or drop it.
// See specs/web-client.md → Changing a workflow.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, InlineNotification, Modal, Tile } from '@carbon/react';
import { dropChange, putLive, type Change } from '../lib/changes.ts';
import { FACTORY } from '../lib/factory.ts';
import { useAction, useMe, usePullState } from '../lib/github.ts';
import { Presence, Status } from './parts.tsx';

/** `named` says which workflow it is for, where the page does not. */
export function ChangeBar({ change, named = false }: { change: Change; named?: boolean }) {
  const canEdit = useMe().data?.canRun;
  const pull = usePullState(FACTORY, change.number, true, 10);
  const live = useAction(putLive);
  const drop = useAction(dropChange);
  const [asking, setAsking] = useState(false);
  const { failed, running, passed } = pull.data?.checks ?? { failed: 0, running: 1, passed: 0 };
  // Right after a commit GitHub lists no checks yet: they are still to come.
  const state = failed ? 'failed' : running || !passed ? 'running' : 'done';
  const busy = live.isPending || drop.isPending || live.isSuccess || drop.isSuccess;
  const error = live.error ?? drop.error ?? pull.error;
  return (
    <Tile className="change-bar">
      <p className="cds--type-body-compact-01">
        {named ? <>A change to {canEdit ? <Link className="cds--link" to={`/workflows/${change.id}/edit`}>{change.id}</Link> : change.id} waits</> : 'A change waits'} in <a className="cds--link" href={change.url} target="_blank" rel="noreferrer">pull request #{change.number}</a>.
      </p>
      <Status status={state} label={{ failed: 'Checks failed', running: 'Checks running', done: 'Checks passed' }[state]} />
      {canEdit && (
        <div className="change-bar__actions">
          <Button size="sm" disabled={state !== 'done' || busy} onClick={() => live.mutate([change, pull.data!.sha])}>{live.isPending ? 'Putting live' : 'Put live'}</Button>
          <Button size="sm" kind="ghost" disabled={busy} onClick={() => setAsking(true)}>Drop</Button>
        </div>
      )}
      {error && <InlineNotification kind="error" title="GitHub said no" subtitle={error.message} lowContrast hideCloseButton />}
      <Presence value={asking}>
        {(_, open) => (
          <Modal open={open} danger size="xs" modalHeading="Drop this change?" primaryButtonText="Drop" secondaryButtonText="Keep"
            onRequestClose={() => setAsking(false)} onRequestSubmit={() => { setAsking(false); drop.mutate([change]); }}>
            <p className="cds--type-body-01">The pull request is closed and its branch deleted. The workflow stays as it is.</p>
          </Modal>
        )}
      </Presence>
    </Tile>
  );
}
