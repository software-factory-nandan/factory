import { Button, Dropdown, Form, Modal, Search, Select, SelectItem, SkeletonText, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow, TextArea, TextInput } from '@carbon/react';
import { Add } from '@carbon/react/icons';
import { useState } from 'react';
import { fileIssue } from '../github';
import { useAction, useFactory } from '../hooks';
import { ago, numberOf, titleOf, updatedOf, type Stage } from '../model';
import { ItemLink, Problem, Title, Turn } from '../ui';

const STAGES: Stage[] = ['Triage', 'Assign', 'Build', 'Review', 'Decide', 'Done'];
const ORDER: Stage[] = ['Decide', 'Review', 'Build', 'Assign', 'Triage', 'Done']; // closest to merged first
const ALL = 'All repositories', OPEN = 'Not done', ANY = 'All stages';

export function Work() {
  const { items, targets, loading, error } = useFactory();
  const [repo, setRepo] = useState(ALL);
  const [stage, setStage] = useState<string>(OPEN);
  const [text, setText] = useState('');
  const [filing, setFiling] = useState(false);
  const shown = items
    .filter((item) => (repo === ALL || item.repo === repo) && (stage === ANY || (stage === OPEN ? item.status.stage !== 'Done' : item.status.stage === stage)))
    .filter((item) => `${titleOf(item)} #${numberOf(item)}`.toLowerCase().includes(text.toLowerCase()))
    .sort((a, b) => ORDER.indexOf(a.status.stage) - ORDER.indexOf(b.status.stage));

  return (
    <>
      <Title text="Every item, from issue to merge." actions={<Button size="md" renderIcon={Add} disabled={!targets.length} onClick={() => setFiling(true)}>File an issue</Button>}>Work</Title>
      <Problem error={error} title="Some of this page could not be loaded" />
      <div className="filters">
        <Search size="md" labelText="Search the items" placeholder="Search" value={text} onChange={(event) => setText(event.target.value)} />
        <Dropdown id="repo" size="md" titleText="Repository" hideLabel label={ALL} items={[ALL, ...targets.map((target) => target.repo)]} selectedItem={repo} onChange={({ selectedItem }) => setRepo(selectedItem ?? ALL)} />
        <Dropdown id="stage" size="md" titleText="Stage" hideLabel label={OPEN} items={[OPEN, ANY, ...STAGES]} selectedItem={stage} onChange={({ selectedItem }) => setStage(selectedItem ?? OPEN)} />
      </div>
      {loading ? <SkeletonText paragraph lineCount={6} /> : (
        <TableContainer>
          <Table aria-label="Items">
            <TableHead><TableRow>{['Item', 'Repository', 'Stage', 'Turn', 'Status', 'Changed'].map((name) => <TableHeader key={name}>{name}</TableHeader>)}</TableRow></TableHead>
            <TableBody>
              {shown.map((item) => (
                <TableRow key={`${item.repo}${numberOf(item)}`}>
                  <TableCell><ItemLink item={item} /></TableCell>
                  <TableCell>{item.repo.split('/')[1]} #{numberOf(item)}</TableCell>
                  <TableCell>{item.status.stage}</TableCell>
                  <TableCell><Turn status={item.status} /></TableCell>
                  <TableCell>{item.status.text}</TableCell>
                  <TableCell className="nowrap">{ago(updatedOf(item))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!shown.length && <p className="empty">Nothing matches.</p>}
        </TableContainer>
      )}
      {filing && <NewIssue repos={targets.map((target) => target.repo)} close={() => setFiling(false)} />}
    </>
  );
}

function NewIssue({ repos, close }: { repos: string[]; close: () => void }) {
  const [repo, setRepo] = useState(repos[0]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const file = useAction(() => fileIssue(repo, title.trim(), body), close);
  return (
    <Modal open modalHeading="File an issue" primaryButtonText={file.isPending ? 'Filing…' : 'File issue'} secondaryButtonText="Cancel" primaryButtonDisabled={!title.trim() || file.isPending} onRequestClose={close} onRequestSubmit={() => file.mutate(undefined)} selectorPrimaryFocus="#new-title">
      <Form onSubmit={(event) => event.preventDefault()}>
        <Stack gap={6}>
          <p>It is public on GitHub. Bob triages it first, and builds it only when you assign it to him.</p>
          <Select id="new-repo" labelText="Repository" value={repo} onChange={(event) => setRepo(event.target.value)}>{repos.map((name) => <SelectItem key={name} value={name} text={name} />)}</Select>
          <TextInput id="new-title" labelText="Title" value={title} onChange={(event) => setTitle(event.target.value)} />
          <TextArea id="new-body" labelText="What should change, and how can Bob tell it is done?" rows={8} value={body} onChange={(event) => setBody(event.target.value)} />
          <Problem error={file.error} />
        </Stack>
      </Form>
    </Modal>
  );
}
