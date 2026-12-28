// The header of a titled page (overview, workflows, runs, settings).
import type { ReactNode } from 'react';
import { PageHeader } from '@carbon/react';

export function PageTitle({ title, text, actions }: { title: string; text: string; actions?: ReactNode }) {
  return (
    <PageHeader.Root className="app-page-header">
      <PageHeader.Content title={title} pageActions={actions}>
        <PageHeader.ContentText>{text}</PageHeader.ContentText>
      </PageHeader.Content>
    </PageHeader.Root>
  );
}
