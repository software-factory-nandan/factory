// Carbon's Empty State pattern: the recipe from the v12 Storybook (Examples/EmptyState,
// packages/react/src/examples/EmptyState, Apache-2.0), with its illustrations in ./empty-state, light or dark with the
// theme. Carbon ships it as example code, not a component.
import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Button, useTheme } from '@carbon/react';
import errorDark from './empty-state/error-dark.svg';
import errorLight from './empty-state/error-light.svg';
import noDataDark from './empty-state/no-data-dark.svg';
import noDataLight from './empty-state/no-data-light.svg';
import notFoundDark from './empty-state/not-found-dark.svg';
import notFoundLight from './empty-state/not-found-light.svg';
import notificationDark from './empty-state/notification-dark.svg';
import notificationLight from './empty-state/notification-light.svg';

const ILLUSTRATIONS = {
  error: [errorLight, errorDark],
  'no-data': [noDataLight, noDataDark],
  'not-found': [notFoundLight, notFoundDark],
  notification: [notificationLight, notificationDark],
} as const;

interface Props {
  kind: keyof typeof ILLUSTRATIONS;
  title: string;
  subtitle?: ReactNode;
  /** One action, a tertiary button: a click, or a route to open. */
  action?: { text: string; onClick?: () => void; to?: string };
  /** `md` for pages and tables, `sm` for cards and panels. */
  size?: 'md' | 'sm';
  headingAs?: 'h2' | 'h3';
}

export function EmptyState({ kind, title, subtitle, action, size = 'md', headingAs: Heading = 'h3' }: Props) {
  const { theme } = useTheme();
  const dark = theme === 'g90' || theme === 'g100';
  return (
    <div className={`cds--empty-state cds--empty-state--${size}`}>
      <img src={ILLUSTRATIONS[kind][dark ? 1 : 0]} alt="" className={`cds--empty-state__illustration--${size}`} />
      <div className="cds--empty-state__content">
        <Heading className={`cds--empty-state__heading cds--empty-state__heading--${size}`}>{title}</Heading>
        {subtitle && <div className="cds--empty-state__subtitle">{subtitle}</div>}
        {action && (
          <div className="cds--empty-state__actions">
            {action.to ? <Button as={RouterLink} to={action.to} kind="tertiary" size="sm" className="cds--empty-state__action">{action.text}</Button>
              : <Button kind="tertiary" size="sm" className="cds--empty-state__action" onClick={action.onClick}>{action.text}</Button>}
          </div>
        )}
      </div>
    </div>
  );
}
