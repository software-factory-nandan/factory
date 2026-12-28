import { Button, Checkbox, CheckboxGroup, FormGroup, Link, Modal, PasswordInput, RadioButton, RadioButtonGroup, SkeletonText, Stack, Tag, TextArea, TextInput, Toggle } from '@carbon/react';
import { Add, CheckmarkFilled, Edit, WarningAltFilled } from '@carbon/react/icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { addAccess, addLabels, getLastCheck, getRepo, getSecrets, getSetup, getTargets, ownerOf, saveTargets, setWorkflow, token } from '../github';
import { useAction } from '../hooks';
import { ACCOUNT, ago, checksOf, FACTORY, WORKFLOWS, type Check, type LastCheck, type Setup, type Target, type Workflow } from '../model';
import { Problem, Title } from '../ui';

const SECRETS = ['BOB_API_KEY', 'FACTORY_APP_PRIVATE_KEY'];
const NEW: Target = { repo: '', base: '', stage: 'staged', workflows: ['triage', 'build', 'review', 'revise'], setup: '', test: '', notes: [] };

export function Targets() {
  const targets = useQuery({ queryKey: ['targets'], queryFn: getTargets });
  const last = useQuery({ queryKey: ['last-check'], queryFn: getLastCheck, refetchInterval: 30_000 });
  const secrets = useQuery({ queryKey: ['secrets'], queryFn: getSecrets });
  const [editing, setEditing] = useState<Target | null>(null);
  const [saved, setSaved] = useState('');
  const missing = secrets.data && SECRETS.filter((name) => !secrets.data!.includes(name));

  return (
    <>
      <Title text="The repositories Bob works on." actions={<Button size="md" renderIcon={Add} disabled={!targets.data} onClick={() => setEditing(NEW)}>Add a repository</Button>}>Targets</Title>
      <Problem error={targets.error ?? last.error ?? secrets.error} title="Some of this page could not be loaded" />
      {saved && <p role="status" className="note">Saved as a pull request. It counts once you <Link inline href={saved} target="_blank" rel="noreferrer">merge it on GitHub</Link>.</p>}
      {targets.isPending && <SkeletonText paragraph lineCount={6} />}
      {targets.data?.map((target) => <Entry key={target.repo} target={target} last={last.data} edit={() => setEditing(target)} />)}
      {targets.data?.length === 0 && <p className="empty">There are none yet. Add one to give Bob work.</p>}
      <section aria-labelledby="factory">
        <h2 id="factory">The factory</h2>
        <ul className="checks">
          {secrets.data === null ? <Line check={{ ok: false, text: 'Cannot tell if its secrets are there: this token has no read access to Secrets' }} />
            : missing && <Line check={missing.length ? { ok: false, text: `Secrets are missing: ${missing.join(', ')}` } : { ok: true, text: 'It has its secrets' }} />}
          {last.data && <li><span>Last check {ago(last.data.at)}. <Link inline href={last.data.url} target="_blank" rel="noreferrer">See it on GitHub</Link></span></li>}
        </ul>
      </section>
      {editing && <Editor target={editing} taken={targets.data!.map((target) => target.repo.toLowerCase())} close={() => setEditing(null)} done={(url) => { setSaved(url); setEditing(null); }} />}
    </>
  );
}

const Line = ({ check, children }: { check: Check; children?: React.ReactNode }) => (
  <li>{check.ok ? <CheckmarkFilled className="ok" aria-label="Fine" /> : <WarningAltFilled className="bad" aria-label="Needs attention" />}<div><span>{check.text}</span>{children}</div></li>
);

function Entry({ target, last, edit }: { target: Target; last?: LastCheck; edit: () => void }) {
  const { repo } = target;
  const setup = useQuery({ queryKey: ['setup', repo], queryFn: () => getSetup(target) });
  const label = useAction(() => addLabels(repo, setup.data!.missing));
  const links = { settings: ['Repository settings', `https://github.com/${repo}/settings`], access: ['Invite', `https://github.com/${repo}/settings/access`], app: ['Install the App', 'https://github.com/apps/factory-nandan/installations/new'], actions: ['Turn on Actions', `https://github.com/${repo}/actions`] };
  return (
    <section aria-label={repo}>
      <div className="title">
        <div>
          <h2><Link size="lg" href={`https://github.com/${repo}`} target="_blank" rel="noreferrer">{repo}</Link> <Tag type={target.stage === 'live' ? 'green' : 'gray'} size="sm">{target.stage}</Tag></h2>
          <p>Builds from {target.base}. {target.workflows.length ? `On: ${target.workflows.join(', ')}` : 'Every workflow is off'}.</p>
        </div>
        <Button kind="ghost" size="md" renderIcon={Edit} onClick={edit} aria-label={`Edit ${repo}`}>Edit</Button>
      </div>
      <Problem error={setup.error ?? label.error} />
      {setup.isPending || last === undefined ? <SkeletonText paragraph lineCount={4} /> : setup.data && (
        <ul className="checks">
          {checksOf(repo, setup.data, last).map((check) => (
            <Line key={check.text} check={check}>
              {check.fix === 'labels' ? <Button kind="ghost" size="sm" disabled={label.isPending} onClick={() => label.mutate(undefined)}>Add them</Button>
                : check.fix && <Link href={links[check.fix][1]} target="_blank" rel="noreferrer">{links[check.fix][0]}</Link>}
            </Line>
          ))}
        </ul>
      )}
      {ownerOf(repo) !== ACCOUNT && <Access repo={repo} />}
      {!!setup.data?.own.length && <details><summary>Its own workflows ({setup.data.own.length})</summary><div className="own">{setup.data.own.map((workflow) => <Own key={workflow.id} repo={repo} workflow={workflow} />)}</div></details>}
    </section>
  );
}

function Own({ repo, workflow: { id, name, state } }: { repo: string; workflow: Setup['own'][number] }) {
  const set = useAction((on: boolean) => setWorkflow(repo, id, on));
  return <div><Toggle id={`w${id}`} size="sm" labelText={name} labelA="Off" labelB="On" toggled={state === 'active'} disabled={set.isPending} onToggle={(on) => set.mutate(on)} /><Problem error={set.error} /></div>;
}

/** GitHub does not let the factory account's token write to someone else's repository. */
function Access({ repo }: { repo: string }) {
  const owner = ownerOf(repo);
  const [value, setValue] = useState('');
  const [has, setHas] = useState(!!token.get(owner));
  const add = useAction(() => addAccess(repo, value.trim()), () => { setValue(''); setHas(true); });
  const create = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Factory client', target_name: owner, expires_in: '30', issues: 'write', actions: 'write' })}`;
  if (has) return <ul className="checks"><Line check={{ ok: true, text: `You can change it from here, with a token for ${owner}` }} /></ul>;
  return (
    <form className="access" onSubmit={(event) => { event.preventDefault(); if (value.trim()) add.mutate(undefined); }}>
      <p>To assign, file issues and change its settings from here, add a token of <strong>{owner}</strong> for this repository, with Issues and Actions: read and write. <Link inline href={create} target="_blank" rel="noreferrer">Create one</Link> while signed in as {owner}. Without it you can do these things on GitHub.</p>
      <div>
        <PasswordInput id={`token-${repo}`} size="md" labelText={`Token of ${owner}`} autoComplete="off" value={value} onChange={(event) => setValue(event.target.value)} />
        <Button type="submit" kind="tertiary" size="md" disabled={!value.trim() || add.isPending}>Add token</Button>
      </div>
      <Problem error={add.error} title="Not added" />
    </form>
  );
}

const ABOUT: Record<Workflow, string> = { 'bug-hunt': 'Bug hunt: look for bugs once a week', triage: 'Triage new issues', build: 'Build assigned issues', review: 'Review pull requests', revise: 'Make requested changes and repair checks' };

function Editor({ target, taken, close, done }: { target: Target; taken: string[]; close: () => void; done: (url: string) => void }) {
  const isNew = !target.repo;
  const [value, setValue] = useState(target);
  const [notes, setNotes] = useState((target.notes ?? []).join('\n'));
  const set = (change: Partial<Target>) => setValue({ ...value, ...change });
  const repo = value.repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
  const wrong = isNew && repo && !/^[\w.-]+\/[\w.-]+$/.test(repo) ? 'Write it as owner/name' : isNew && taken.includes(repo.toLowerCase()) ? 'It is already a target' : '';

  const save = useAction(async (remove: boolean) => {
    if (remove) return done((await saveTargets((all) => all.filter((one) => one.repo !== target.repo), `Targets: remove ${target.repo}`)).html_url);
    const next: Target = { ...value, repo, notes: notes.split('\n').map((note) => note.trim()).filter(Boolean), workflows: WORKFLOWS.filter((workflow) => value.workflows.includes(workflow)) };
    if (isNew) {
      const found = await getRepo(repo);
      if (found.private) throw new Error('It is private. The logs of the factory are public, so it only works on public repositories.');
      next.repo = found.full_name;
      next.base ||= found.default_branch;
    }
    done((await saveTargets((all) => (isNew ? [...all, next] : all.map((one) => (one.repo === target.repo ? next : one))), `Targets: ${isNew ? 'add' : 'change'} ${next.repo}`)).html_url);
  });

  return (
    <Modal open modalHeading={isNew ? 'Add a repository' : `Edit ${target.repo}`} primaryButtonText={save.isPending ? 'Saving…' : 'Save as a pull request'} secondaryButtonText="Cancel" primaryButtonDisabled={!repo || !!wrong || (!isNew && !value.base.trim()) || save.isPending} onRequestClose={close} onRequestSubmit={() => save.mutate(false)} hasScrollingContent>
      <Stack gap={6}>
        {isNew && <TextInput id="repo" data-modal-primary-focus labelText="Repository" placeholder="owner/name" value={value.repo} invalid={!!wrong} invalidText={wrong} onChange={(event) => set({ repo: event.target.value })} />}
        <TextInput id="base" data-modal-primary-focus={isNew ? undefined : true} labelText="Branch to build from" helperText={isNew ? 'Empty: its default branch' : undefined} value={value.base} onChange={(event) => set({ base: event.target.value })} />
        <RadioButtonGroup name="stage" legendText="Stage" orientation="vertical" valueSelected={value.stage} onChange={(stage) => set({ stage: stage as Target['stage'] })}>
          <RadioButton id="staged" value="staged" labelText="Staged: Bob does the work and publishes nothing" />
          <RadioButton id="live" value="live" labelText="Live: Bob comments and opens pull requests" />
        </RadioButtonGroup>
        <CheckboxGroup legendText="Workflows">
          {WORKFLOWS.map((workflow) => <Checkbox key={workflow} id={workflow} labelText={ABOUT[workflow]} checked={value.workflows.includes(workflow)} onChange={(_, { checked }) => set({ workflows: checked ? [...value.workflows, workflow] : value.workflows.filter((one) => one !== workflow) })} />)}
        </CheckboxGroup>
        <TextArea id="setup" labelText="Setup command" helperText="Runs before Bob works. Empty if there is none." rows={2} value={value.setup ?? ''} onChange={(event) => set({ setup: event.target.value })} />
        <TextArea id="test" labelText="Test command, or how to test" rows={2} value={value.test ?? ''} onChange={(event) => set({ test: event.target.value })} />
        <TextArea id="notes" labelText="Notes for Bob, one per line" helperText="Only what the repository's own guides do not say." rows={6} value={notes} onChange={(event) => setNotes(event.target.value)} />
        {!isNew && <FormGroup legendText="Remove"><Button kind="danger--ghost" size="sm" disabled={save.isPending} onClick={() => save.mutate(true)}>Remove it from the factory</Button></FormGroup>}
        <Problem error={save.error} title="Not saved" />
        <p className="hint">Saving needs a token of {ACCOUNT} that can write Contents and Pull requests of {FACTORY.split('/')[1]}.</p>
      </Stack>
    </Modal>
  );
}
