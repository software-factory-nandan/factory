import { InlineNotification, Link, Tag } from '@carbon/react';
import type { ReactNode } from 'react';
import { numberOf, titleOf, type Item, type Status } from './model';

export const Problem = ({ error, title = 'That did not work' }: { error: Error | null; title?: string }) =>
  error && <InlineNotification kind="error" lowContrast hideCloseButton title={title} subtitle={error.message} />;

export const Title = ({ children, text, actions }: { children: ReactNode; text?: ReactNode; actions?: ReactNode }) => (
  <div className="title">
    <div><h1>{children}</h1>{text && <p>{text}</p>}</div>
    {actions && <div className="actions">{actions}</div>}
  </div>
);

export const itemLink = (item: Item) => `#/work/${item.repo}/${numberOf(item)}`;
export const ItemLink = ({ item }: { item: Item }) => <Link href={itemLink(item)}>{titleOf(item)}</Link>;

const COLOR = { you: 'blue', bob: 'purple', done: 'green' } as const;
const WHO = { you: 'You', bob: 'Bob', done: 'Done' };
export const Turn = ({ status }: { status: Status }) => <Tag type={COLOR[status.turn]} size="sm">{WHO[status.turn]}</Tag>;
