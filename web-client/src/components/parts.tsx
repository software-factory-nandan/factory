// Presentational parts used across pages, each built from Carbon components only.
import { createContext, memo, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type RefObject, type TransitionEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AILabel, AILabelContent, CodeSnippet, preview__IconIndicator as IconIndicator, SidePanel,
  useTheme,
  StructuredListBody, StructuredListCell, StructuredListRow, StructuredListWrapper, VStack,
} from '@carbon/react';
import type { Status as State } from '../lib/factory.ts';
import { useReducedMotion, useThemeSetting } from '../lib/hooks.ts';

type IndicatorKind = 'failed' | 'succeeded' | 'in-progress' | 'incomplete' | 'not-started' | 'pending' | 'undefined';
const STATUS: Record<string, [IndicatorKind, string]> = {
  pending: ['not-started', 'Pending'], queued: ['pending', 'Queued'], waiting: ['pending', 'Needs you'], running: ['in-progress', 'Running'], done: ['succeeded', 'Done'],
  skipped: ['undefined', 'Skipped'], failed: ['failed', 'Failed'], cancelled: ['incomplete', 'Cancelled'],
};

/** A run's or step's status, or `label` with that status's icon (the Overview's counts). */
export function Status({ status, label }: { status: State | 'waiting'; label?: string }) {
  const [kind, text] = STATUS[status] ?? ['undefined', status];
  return <IconIndicator kind={kind} label={label ?? text} size={16} />;
}

/** Marks what an AI agent does or wrote, per Carbon's AI guidance. */
export const AgentLabel = () => agentLabel('mini');

/** The AI label itself, as an element of Carbon's AILabel (a SidePanel's decorator must be one). */
function agentLabel(size: 'mini' | 'xs') {
  return (
    <AILabel size={size} autoAlign aiText="AI">
      <AILabelContent>
        <VStack gap={2}>
          <p className="cds--type-label-01">AI agent</p>
          <p className="cds--type-body-compact-01">IBM Bob does this step. Review its output before relying on it.</p>
        </VStack>
      </AILabelContent>
    </AILabel>
  );
}

/** The factory mark (the GitHub account's avatar) in the text colour, so it follows the theme. */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg className="app-logo" width={size} height={size} viewBox="70 55 320 320" aria-hidden="true">
      <path fillRule="evenodd" d="M86 135h40v105h32l72-44v40l72-44v40l72-44v172H86ZM120 286h38v40h-38Zm90 0h40v40h-40Zm92 0h40v40h-40Z" />
      <g transform="translate(286 118)">
        <circle r="29" fill="none" stroke="currentColor" strokeWidth="26" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M-11-57h22v22h-22Z" transform={`rotate(${a})`} />)}
      </g>
    </svg>
  );
}

export const Helper = ({ children }: { children: ReactNode }) => <p className="cds--form__helper-text">{children}</p>;

/** Label and value rows: flush inside padded content, otherwise full width with its text inset like pane sections. */
export function KeyValues({ entries, flush = false }: { entries: [string, ReactNode][]; flush?: boolean }) {
  return (
    <StructuredListWrapper isCondensed isFlush={flush}>
      <StructuredListBody>
        {entries.map(([k, v]) => (
          <StructuredListRow key={k}>
            <StructuredListCell noWrap>{k}</StructuredListCell>
            <StructuredListCell>{v}</StructuredListCell>
          </StructuredListRow>
        ))}
      </StructuredListBody>
    </StructuredListWrapper>
  );
}

/** Copyable multi-line text in a rounded well, inside its container's padding. */
export const Snippet = ({ text, rows }: { text: string; rows?: number }) => (
  <CodeSnippet type="multi" wrapText feedback="Copied" maxCollapsedNumberOfRows={rows}>{text}</CodeSnippet>
);

/** A local date as a URL and the Overview's calendar key it, `2026-12-20`. */
export const localDay = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** A date and time that fits one table line, e.g. "Nov 20, 6:03 AM". */
export const when = (t?: number) => (t ? new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

// ---------- side panels and panes ----------

/** The shell's frame: side panels render into it, so the width a panel's resizer sets reaches the workspace. */
export const FRAME_ID = 'app-frame';

/**
 * A modal while it shows, for as long as Carbon animates it. Carbon's Modal fades only when `open` changes on a mounted
 * modal, so this mounts it closed and opens it a frame later, and on close keeps it, with its last value, until the
 * fade ends. Each opening mounts a fresh modal, with fresh state.
 */
export function Presence<T>({ value, children }: { value: T | false | null | undefined; children: (value: T, open: boolean) => ReactNode }) {
  const [shown, setShown] = useState<{ value: T }>();
  const [open, setOpen] = useState(false);
  const still = useReducedMotion(); // then Carbon runs no fade, so none ends
  useEffect(() => {
    if (!value) { setOpen(false); if (still) setShown(undefined); return; }
    setShown({ value });
    // Two frames, so the closed modal is painted and its transition has a start.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => setOpen(true)); });
    return () => cancelAnimationFrame(frame);
  }, [value, still]);
  if (!shown) return null;
  // React's events bubble through portals too.
  const ended = (e: TransitionEvent) => { if (!open && (e.target as Element).classList.contains('cds--modal')) setShown(undefined); };
  return <div className="presence" onTransitionEnd={ended}>{children(shown.value, open)}</div>;
}

/**
 * The right-hand panel of a workflow and a run: Carbon's resizable SidePanel, floating beside the workspace, which makes
 * room for it (carbon-overrides.scss → the rounded UI shell).
 */
export function SidePane({ open, onClose, title, subtitle, agent = false, children }: {
  open: boolean; onClose: () => void; title: string; subtitle?: ReactNode; agent?: boolean; children: ReactNode;
}) {
  // The panel takes the page's theme, or on the light shell g10, whose white layer stands off the grey shell as the
  // workspace does (on its own quiet surface it would merge with the shell).
  const { theme: page } = useTheme();
  const { shell } = useThemeSetting();
  const theme = shell === 'g10' ? 'g10' : page;
  const latest = useRef(onClose);
  latest.current = onClose;
  const host = document.getElementById(FRAME_ID);
  if (!host) return null;
  // Only what the panel's frame shows goes to Carbon's SidePanel, as plain values; the rest reaches it through
  // context. Carbon takes the panel's width afresh whenever SidePanel renders, but measures a drag of its resizer
  // from where the drag began: a render mid-drag (a parent's, as the workspace narrows) would add the drag again.
  return createPortal(
    <PaneContent.Provider value={{ subtitle, children }}>
      <PaneFrame theme={theme ?? 'white'} open={open} title={title} agent={agent} latest={latest} />
    </PaneContent.Provider>,
    host,
  );
}

const PaneContent = createContext<{ subtitle?: ReactNode; children?: ReactNode }>({});
const PaneSlot = ({ part }: { part: 'subtitle' | 'children' }) => <>{useContext(PaneContent)[part]}</>;

/** Carbon's SidePanel, rendered again only when its frame changes (see SidePane). */
const PaneFrame = memo(function PaneFrame({ theme, open, title, agent, latest }: {
  theme: string; open: boolean; title: string; agent: boolean; latest: RefObject<() => void>;
}) {
  const close = useCallback(() => latest.current(), [latest]);
  return (
    // The frame is the dark column's g100; the panel takes the page's theme.
    <SidePanel className={`cds--${theme}`} open={open} onRequestClose={close} size="sm" resizable slideIn={false} includeOverlay={false} id="end-pane"
      title={title} subtitle={<PaneSlot part="subtitle" />} decorator={agent ? agentLabel('xs') : undefined} closeIconDescription="Close the panel"
      // Focus stays where it was, as Carbon does for a panel that slides in beside the page (this one has no overlay
      // either): left to itself, SidePanel focuses its first focusable element on opening, the resizer, which then
      // shows as keyboard-focused. The content is not focusable, so naming it moves no focus.
      selectorPrimaryFocus=".cds--side-panel__inner-content">
      <PaneSlot part="children" />
    </SidePanel>
  );
});
