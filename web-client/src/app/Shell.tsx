// The app shell, in Carbon's rounded inset frame: the dark navigation column (the header as its top row, the side nav,
// and round actions at its foot), the page in its own rounded workspace, and side panels floating beside it. On a phone
// the header spans the top and its menu button opens the column as a drawer over the page.
import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  Button, ContentSwitcher, GlobalTheme, Header, HeaderMenuButton, HeaderName, IconButton, Popover, PopoverContent, ScrollGradient, SideNav,
  SideNavDivider, SideNavItems, SideNavLink, SkipToContent, Switch, Toggle, UserAvatar, VStack,
} from '@carbon/react';
import { Activity, Dashboard, Flow, Laptop, Moon, Notebook, Notification, Settings, Sun, TaskApproved } from '@carbon/icons-react';
import { FRAME_ID, Helper, Logo } from '../components/parts.tsx';
import { ErrorPage } from '../components/ErrorPage.tsx';
import { FACTORY, isLive, type Decision } from '../lib/factory.ts';
import { signOut, useDecisions, useMe, useRuns } from '../lib/github.ts';
import { useNarrow, useThemeSetting, type ThemeSetting } from '../lib/hooks.ts';
import { DecisionsPage } from '../pages/Decisions.tsx';
import { EditorPage } from '../pages/Editor.tsx';
import { MemoryPage } from '../pages/Memory.tsx';
import { OverviewPage } from '../pages/Overview.tsx';
import { RunPage } from '../pages/Run.tsx';
import { RunsPage } from '../pages/Runs.tsx';
import { SettingsPage } from '../pages/Settings.tsx';
import { WorkflowPage } from '../pages/Workflow.tsx';
import { WorkflowsPage } from '../pages/Workflows.tsx';

const MODES: ThemeSetting[] = ['light', 'system', 'dark'];
const MODE_ICONS = { light: Sun, system: Laptop, dark: Moon };

export function Shell() {
  const open = useDecisions().data?.filter((d) => d.state === 'open') ?? [];
  const { theme, shell } = useThemeSetting();
  // On a phone the navigation is a drawer: the menu button opens it; a link, the scrim or Escape closes it.
  const narrow = useNarrow();
  const [menu, setMenu] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMenu(false), [pathname, narrow]);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  return (
    <GlobalTheme theme={theme}>
      <div id={FRAME_ID} className={`app-frame cds--${shell}${menu ? ' app-frame--menu' : ''}`}>
        <Header aria-label="Software Factory">
          {/* A button, not a link to #main-content: the address after # is the page. */}
          <SkipToContent href="#main-content" onClick={(e) => { e.preventDefault(); document.getElementById('main-content')?.focus(); }} />
          {narrow && <HeaderMenuButton aria-label={menu ? 'Close menu' : 'Open menu'} isActive={menu} aria-expanded={menu} onClick={() => setMenu(!menu)} />}
          <HeaderName as={Link} to="/" prefix="">
            <span className="app-brand"><Logo />Software&nbsp;<span className="app-header__product">Factory</span></span>
          </HeaderName>
        </Header>
        <Nav open={open.length} drawer={narrow} expanded={!narrow || menu} onClose={() => setMenu(false)} />
        <Foot open={open} />
        <main id="main-content" tabIndex={-1} className={`app-workspace cds--${theme}`}>
          <ScrollGradient color="var(--workspace-fill)"><Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/decisions" element={<DecisionsPage />} />
            <Route path="/decisions/:id" element={<DecisionsPage />} />
            <Route path="/runs" element={<RunsPage />} />
            <Route path="/runs/:id" element={<RunPage />} />
            <Route path="/workflows" element={<WorkflowsPage />} />
            <Route path="/workflows/:id" element={<WorkflowPage />} />
            <Route path="/workflows/:id/edit" element={<EditorPage />} />
            <Route path="/memory" element={<MemoryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<ErrorPage status={404} back={[{ text: 'Go to the overview', to: '/' }]} />} />
          </Routes></ScrollGradient>
        </main>
      </div>
    </GlobalTheme>
  );
}

/**
 * Carbon's side nav with the open decisions and live runs counted beside their links: always expanded, or on a phone a
 * drawer over Carbon's scrim (focus may leave it for the foot's actions, which show with it, without closing it).
 */
function Nav({ open, drawer, expanded, onClose }: { open: number; drawer: boolean; expanded: boolean; onClose: () => void }) {
  const { pathname } = useLocation();
  const live = useRuns().data?.filter(isLive).length ?? 0;
  const link = (to: string, label: string, icon: ComponentType, count = 0) => (
    <SideNavLink as={Link} to={to} renderIcon={icon} isActive={to === '/' ? pathname === '/' : pathname.startsWith(to)}>
      {label}{count > 0 && <span className="app-nav__count">{count}</span>}
    </SideNavLink>
  );
  return (
    <SideNav aria-label="Main" expanded={expanded} isFixedNav={!drawer} isChildOfHeader={false} className="app-nav"
      addFocusListeners={!drawer} onOverlayClick={onClose}>
      <SideNavItems>
        {link('/', 'Overview', Dashboard)}
        {link('/decisions', 'Decisions', TaskApproved, open)}
        {link('/runs', 'Runs', Activity, live)}
        {link('/workflows', 'Workflows', Flow)}
        <SideNavDivider />
        {link('/memory', 'Memory', Notebook)}
        {link('/settings', 'Settings', Settings)}
      </SideNavItems>
    </SideNav>
  );
}

/** The round actions at the column's foot, each opening its panel beside the column; one open at a time. */
function Foot({ open }: { open: Decision[] }) {
  const [panel, setPanel] = useState<string>();
  const { setting, choose, shell, shellThemed, themeShell } = useThemeSetting();
  const navigate = useNavigate();
  const me = useMe().data;
  const close = () => setPanel(undefined);
  // A panel's content takes the theme opposite the column's, so it stands out from the column it opens beside.
  const themed = shell === 'g100' ? 'cds--white' : 'cds--g100';
  const ModeIcon = MODE_ICONS[setting];

  const pop = (label: string, icon: ReactNode, content: ReactNode, id = label) => (
    <Popover open={panel === id} align="right-end" isTabTip onRequestClose={close}>
      <IconButton kind="ghost" size="lg" label={label} align="top" aria-expanded={panel === id} onClick={() => setPanel(panel === id ? undefined : id)}>{icon}</IconButton>
      <PopoverContent className={`app-pop ${themed}`}>{panel === id && <PanelBody>{content}</PanelBody>}</PopoverContent>
    </Popover>
  );

  return (
    <div className="app-nav__foot">
      {pop(open.length ? `Notifications, ${open.length} open` : 'Notifications',
        <span className="app-bell"><Notification size={20} />{open.length > 0 && <span className="app-bell__dot" />}</span>,
        <VStack gap={4}>
          <h2 className="cds--type-heading-compact-01">Needs you</h2>
          {open.length === 0 ? <p className="cds--type-body-compact-01 app-pop__empty">Nothing needs you</p> : open.slice(0, 5).map((d) => (
            <button key={d.id} className="app-notif" onClick={() => { close(); navigate(`/decisions/${d.id}`); }}>
              <span className="app-notif__title">{d.title}</span>
              <span className="app-notif__meta">{d.repo} #{d.number}</span>
            </button>
          ))}
          {open.length > 0 && <div><Button kind="ghost" size="sm" onClick={() => { close(); navigate('/decisions'); }}>Open decisions ({open.length})</Button></div>}
        </VStack>, 'notifications')}
      {pop('Theme', <ModeIcon size={20} />, (
        <VStack gap={5}>
          <h2 className="cds--type-heading-compact-01">Theme</h2>
          <ContentSwitcher size="md" selectedIndex={MODES.indexOf(setting)} onChange={({ index }) => choose(MODES[index ?? 1])}>
            <Switch name="light"><Sun />Light</Switch>
            <Switch name="system"><Laptop />System</Switch>
            <Switch name="dark"><Moon />Dark</Switch>
          </ContentSwitcher>
          <Toggle id="theme-shell" size="sm" labelText="Theme the shell" hideLabel={false} labelA="Off" labelB="On" toggled={shellThemed} onToggle={themeShell} />
        </VStack>
      ))}
      {pop('Account', <UserAvatar name={me?.login ?? ''} size="sm" />, (
        <VStack gap={5}>
          <VStack gap={2}>
            <strong className="cds--type-body-compact-01">{me?.login}</strong>
            <Helper>{me?.role} access to {FACTORY}</Helper>
            {me && !me.canRun && <Helper>You can look at everything. Starting and stopping Bob takes write access.</Helper>}
          </VStack>
          <div><Button kind="ghost" size="sm" onClick={() => signOut()}>Sign out</Button></div>
        </VStack>
      ))}
    </div>
  );
}

/** A popover's content, focused when it opens so that Escape and focus leaving it reach the popover. */
function PanelBody({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return <div ref={ref} tabIndex={-1} className="app-pop__body">{children}</div>;
}
