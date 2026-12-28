// Carbon's FullPageError for a page GitHub refused, by status, and the loading line or connectivity error a page
// shows otherwise.
import type { MouseEvent } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { FullPageError, InlineLoading, Link } from '@carbon/react';
import { EmptyState } from './EmptyState.tsx';

/** A way out of an error page: a route in the app, or an action. */
export interface Go { text: string; to?: string; onClick?: () => void }

/** The HTTP status GitHub answered a failed request with; none when it never answered. */
export const statusOf = (error: unknown) => (error as { status?: number } | null)?.status;

const SAID = (detail?: string) => (detail ? ` GitHub said: “${detail}”` : '');

/** Title, Carbon kind and description for a status. */
function describe(status: number, detail?: string) {
  if (status === 403) return { kind: '403', title: 'Access denied', description: `This token is not allowed to see this. It needs the factory repository, with Actions: read and write.${SAID(detail)}` } as const;
  if (status === 404) return { kind: '404', title: 'Page not found', description: 'The page you requested has moved or is unavailable, or the address is not valid. Check the address, or go on from one of these pages.' } as const;
  const custom = (title: string, why: string) => ({ kind: 'custom', title, description: `${why}${SAID(detail)}` } as const);
  if (status === 429) return custom('Too many requests', 'GitHub is asked too often just now. Wait a while, then try again.');
  if (status >= 500) return custom('GitHub is unavailable', 'GitHub cannot answer just now. Try again in a moment.');
  return custom('The request was refused', 'GitHub refused the request for this page.');
}

const retries = (status: number) => status === 429 || status >= 500;

/**
 * The full-page error for a status. `title` names what was not found (404 only); `back` is the page's way out;
 * `onRetry` adds Try again where trying again can help.
 */
export function ErrorPage({ status, title, detail, back = [], onRetry }: {
  status: number; title?: string; detail?: string; back?: Go[]; onRetry?: () => void;
}) {
  const page = describe(status, detail);
  const links: Go[] = [...(onRetry && retries(status) ? [{ text: 'Try again', onClick: onRetry }] : []), ...back];
  return (
    <FullPageError {...page} title={status === 404 && title ? title : page.title} label={`Error ${status}`} className="error-page">
      <div className="error-page__links">{links.map((go) => <GoLink key={go.text} go={go} />)}</div>
    </FullPageError>
  );
}

function GoLink({ go }: { go: Go }) {
  const text = `– ${go.text}`;
  if (go.to) return <Link as={RouterLink} to={go.to} size="lg">{text}</Link>;
  return <Link href="" size="lg" onClick={(e: MouseEvent) => { e.preventDefault(); go.onClick?.(); }}>{text}</Link>;
}

/**
 * Why a page's own request failed: the full-page error for GitHub's status, or, when it never answered,
 * the error empty state with Try again.
 */
export function RequestError({ error, what, notFound, back, onRetry }: {
  error: Error; what: string; notFound?: string; back: Go; onRetry: () => void;
}) {
  const status = statusOf(error);
  if (!status) {
    return (
      <div className="empty-wrap empty-wrap--fill">
        <EmptyState kind="error" headingAs="h2" title={`Could not load the ${what.toLowerCase()}`} subtitle={error.message} action={{ text: 'Try again', onClick: onRetry }} />
      </div>
    );
  }
  return <ErrorPage status={status} title={notFound} detail={error.message} back={[back]} onRetry={onRetry} />;
}

/** A page that shows one thing: its loading line until it loads, or why it could not. */
export function PageState({ loading, error, what, back, onRetry }: { loading: string; error?: Error | null; what: string; back: Go; onRetry: () => void }) {
  if (!error) return <div className="page-state"><InlineLoading description={loading} /></div>;
  return <RequestError error={error} what={what} notFound={`${what} not found`} back={back} onRetry={onRetry} />;
}
