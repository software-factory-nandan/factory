// The workflow editor: the workflow's graph, a form for each step, and what can be added. It changes the file's text;
// saving opens a pull request. See specs/web-client.md → Changing a workflow.
import { useCallback, useMemo, useState, type DragEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Breadcrumb, BreadcrumbItem, Button, IconButton, InlineLoading, InlineNotification, PageHeader } from '@carbon/react';
import { Add, Close, Reset, Save } from '@carbon/icons-react';
import { ChangeBar } from '../components/ChangeBar.tsx';
import { NewServer } from '../components/editor/NewServer.tsx';
import { DRAG, Palette } from '../components/editor/Palette.tsx';
import { StepForm } from '../components/editor/StepForm.tsx';
import { ErrorPage, PageState } from '../components/ErrorPage.tsx';
import { Graph } from '../components/Graph.tsx';
import { Presence } from '../components/parts.tsx';
import { saveWorkflow, useChanges, useSources, type Change, type Sources } from '../lib/changes.ts';
import { useDraft } from '../lib/draft.ts';
import { addOutput, addSubagent, offered, problems, serverPath, serverText, setImport, type Server } from '../lib/edit.ts';
import { readBody, readFile } from '../lib/file.ts';
import { editUrl, useAction, useMe } from '../lib/github.ts';
import { importsOf, readWorkflow, type Step } from '../lib/workflow.ts';

const BACK = { text: 'Go to workflows', to: '/workflows' };
/** The rules in shared/ serve every workflow, so these steps only show what they do. */
const SHARED = /^(memory|learn|check-)/;

export function EditorPage() {
  const { id = '' } = useParams();
  const me = useMe();
  const changes = useChanges();
  const change = changes.data?.find((c) => c.id === id);
  const sources = useSources(id, changes.data && !!change);
  if (me.data && !me.data.canRun) return <Navigate to={`/workflows/${id}`} replace />;
  if (!me.data || !sources.data) {
    return <PageState loading="Loading the editor" error={me.error ?? changes.error ?? sources.error} what="Workflow" back={BACK} onRetry={() => { void changes.refetch(); void sources.refetch(); }} />;
  }
  return <Editor key={id} id={id} sources={sources.data} change={change} />;
}

function Editor({ id, sources, change }: { id: string; sources: Sources; change?: Change }) {
  const [draft, setDraft] = useDraft(id);
  const [selected, select] = useState<string>();
  const [palette, setPalette] = useState(false);
  const [adding, setAdding] = useState(false);
  const [checked, setChecked] = useState(false);
  const [round, setRound] = useState(0); // a discard starts the open form afresh, as a dropped change does
  const save = useAction(saveWorkflow);
  const texts = useMemo(() => ({ ...sources.texts, ...draft?.texts }), [sources, draft]);
  const main = `${id}.md`;
  const source = texts[main];
  const wf = useMemo(() => source && readWorkflow(id, source, Object.fromEntries(importsOf(source).map((p) => [p, texts[p] ?? '']))), [id, source, texts]);
  const pick = useCallback((step: string | undefined) => select(step), []);
  if (!source || !wf) return <ErrorPage status={404} back={[BACK]} />;

  /** Changes files; one that is again as it was is no longer part of the draft. */
  const edit = (files: Record<string, string>) => {
    save.reset();
    const next = Object.fromEntries(Object.entries({ ...draft?.texts, ...files }).filter(([p, text]) => text !== sources.texts[p]));
    const from = Object.fromEntries(Object.keys(next).map((p) => [p, draft && p in draft.texts ? draft.from[p] : sources.hashes[p]]));
    setDraft(Object.keys(next).length ? { texts: next, from } : undefined);
  };
  const { front, body } = readFile(source);
  const servers = Object.keys(texts).filter((p) => p.startsWith('shared/mcp/'));
  const used = importsOf(source);
  const nameOf = (path: string) => Object.keys(readFile(texts[path]).front['mcp-servers'] ?? {})[0] ?? path;
  const outputs = Object.keys(front['safe-outputs'] ?? {});
  const wrong = problems(source);

  const addServer = (s: Server) => { edit({ [serverPath(s.name)]: serverText(s), [main]: setImport(source, serverPath(s.name), true) }); select(`mcp-${s.name}`); };
  const add = (entry: string) => {
    const [kind, what] = entry.split(/:(.*)/);
    if (kind === 'server') setAdding(true);
    if (kind === 'mcp') { edit({ [main]: setImport(source, what, true) }); select(`mcp-${nameOf(what)}`); }
    if (kind === 'output') { edit({ [main]: addOutput(source, what) }); select('publish'); }
    if (kind === 'subagent') {
      const names = readBody(body).blocks.map((b) => b.name);
      let n = names.length + 1;
      while (names.includes(`helper-${n}`)) n++;
      edit({ [main]: addSubagent(source, `helper-${n}`) });
      select(`agent-${names.length}`);
    }
  };
  const submit = () => {
    setChecked(true);
    if (wrong.length || !draft) return;
    save.mutate([id, `${sources.hashes[main] ? 'Change' : 'Add'} the ${id} workflow`, draft, change], { onSuccess: () => { setDraft(undefined); setChecked(false); } });
  };
  const discard = () => { save.reset(); setChecked(false); setDraft(undefined); setRound(round + 1); if (selected && !/^(start|agent|publish)$/.test(selected)) select(undefined); };
  const form = (step: Step) => !SHARED.test(step.id) && (
    <StepForm key={`${step.id}-${round}-${change?.number}`} step={step} source={source} githubUrl={editUrl(id)}
      serverFile={step.id.startsWith('mcp-') ? used.find((p) => p in texts && nameOf(p) === step.title) : undefined}
      onChange={(next) => edit({ [main]: next })} onRemove={(next) => { select(undefined); edit({ [main]: next }); }} />
  );

  return (
    <div className="page page--fill">
      <PageHeader.Root>
        <PageHeader.BreadcrumbBar border={false}>
          <Breadcrumb noTrailingSlash>
            <BreadcrumbItem><Link to="/workflows">Workflows</Link></BreadcrumbItem>
            {sources.hashes[main] && !change ? <BreadcrumbItem><Link to={`/workflows/${id}`}>{id}</Link></BreadcrumbItem> : <BreadcrumbItem>{id}</BreadcrumbItem>}
            <BreadcrumbItem isCurrentPage>Edit</BreadcrumbItem>
          </Breadcrumb>
        </PageHeader.BreadcrumbBar>
        <PageHeader.Content title={/^# (.+)/m.exec(body)?.[1] ?? id} pageActions={
          <div className="editor__actions">
            {save.isPending && <InlineLoading description="Saving" />}
            {draft && !save.isPending && <IconButton kind="ghost" size="md" align="bottom" label="Discard edits" onClick={discard}><Reset /></IconButton>}
            <Button size="md" renderIcon={Save} disabled={!draft || save.isPending} onClick={submit}>Save</Button>
          </div>
        }>
          <PageHeader.ContentText>{draft ? 'Your edits are only in this tab until you save them.' : 'Choose a step to change it. Saving opens a pull request, and nothing is live before you say so.'}</PageHeader.ContentText>
        </PageHeader.Content>
      </PageHeader.Root>
      <div className="editor" onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
        onDrop={(e: DragEvent) => { const entry = e.dataTransfer.getData(DRAG); if (entry) { e.preventDefault(); add(entry); } }}>
        <Graph wf={wf} selection={[selected, pick]} form={form}>
          <div className="editor__notes">
            {change && <ChangeBar change={change} />}
            {save.error && <InlineNotification kind="error" title="Not saved" subtitle={save.error.message} lowContrast hideCloseButton />}
            {checked && wrong.length > 0 && <InlineNotification kind="warning" title="Not saved yet" subtitle={wrong.map((p) => p.text).join(' ')} lowContrast onClose={() => setChecked(false)} />}
          </div>
          <div className={`editor__palette${palette ? ' editor__palette--open' : ''}`} inert={!palette}>
            <Palette onAdd={add} groups={[
              { label: 'Subagents', entries: [{ id: 'subagent', label: 'New subagent' }] },
              { label: 'MCP servers', entries: [...servers.filter((p) => !used.includes(p)).map((p) => ({ id: `mcp:${p}`, label: nameOf(p) })), { id: 'server', label: 'New server' }] },
              { label: 'Bob may publish', entries: offered(outputs, wf.inputs.some((i) => i.name === 'number')).map((o) => ({ id: `output:${o.key}`, label: o.label })) },
            ]} />
          </div>
          <div className="editor__tools">
            <Button kind={palette ? 'secondary' : 'primary'} size="md" renderIcon={palette ? Close : Add} aria-expanded={palette} onClick={() => setPalette(!palette)}>{palette ? 'Close' : 'Add'}</Button>
          </div>
        </Graph>
      </div>
      <Presence value={adding}>{(_, open) => <NewServer open={open} taken={servers.map(nameOf)} onAdd={addServer} onClose={() => setAdding(false)} />}</Presence>
    </div>
  );
}
