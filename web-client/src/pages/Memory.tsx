// What people taught Bob: the files on the memory branch, a card each, to read here and correct on GitHub.
import { Button, preview__Card, SkeletonText } from '@carbon/react';
import { Edit } from '@carbon/icons-react';
import { EmptyState } from '../components/EmptyState.tsx';
import { RequestError } from '../components/ErrorPage.tsx';
import { Markdown } from '../components/Markdown.tsx';
import { PageTitle } from '../components/Page.tsx';
import { memoryEditUrl, useMemory } from '../lib/github.ts';

const { Card } = preview__Card;

export function MemoryPage() {
  const memory = useMemory();
  if (memory.error) return <RequestError error={memory.error} what="Memory" back={{ text: 'Go to the overview', to: '/' }} onRetry={() => memory.refetch()} />;
  return (
    <div className="page">
      <PageTitle title="Memory" text="What Bob keeps between runs. Teach him on a pull request, or edit a note. Anyone can read these." />
      <div className="page-body">
        {memory.isPending && <Card aria-busy="true"><Card.Body><SkeletonText paragraph lineCount={5} /></Card.Body></Card>}
        {memory.data?.length === 0 && <div className="empty-wrap"><EmptyState kind="no-data" title="Nothing remembered yet" subtitle="Bob saves a note when someone corrects him, or when he finds a command that works." /></div>}
        {memory.data?.map(({ path, text }) => (
          <Card key={path}>
            <Card.Header><Card.Title label={path === 'general.md' ? 'Every repository' : 'One repository'}>{path.replace(/\.md$/, '')}</Card.Title></Card.Header>
            <Card.Body><Markdown text={text} /></Card.Body>
            <Card.Footer><Card.Action><Button kind="ghost" size="lg" renderIcon={Edit} href={memoryEditUrl(path)} target="_blank" rel="noreferrer">Edit on GitHub</Button></Card.Action></Card.Footer>
          </Card>
        ))}
      </div>
    </div>
  );
}
