import { Content, Header, HeaderGlobalAction, HeaderGlobalBar, HeaderMenuButton, HeaderMenuItem, HeaderName, HeaderNavigation, HeaderSideNavItems, SideNav, SideNavItems, SkipToContent } from '@carbon/react';
import { Asleep, Light, Logout } from '@carbon/react/icons';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GitHubError, token } from './github';
import { useHash } from './hooks';
import { Home } from './pages/Home';
import { Insights } from './pages/Insights';
import { SignIn } from './pages/SignIn';
import { Story } from './pages/Story';
import { Targets } from './pages/Targets';
import { Work } from './pages/Work';
import './styles.scss';

const expired = (error: unknown) => error instanceof GitHubError && error.status === 401;
let onExpired = (_: Error) => {};
const client = new QueryClient({
  queryCache: new QueryCache({ onError: (error) => { if (expired(error)) onExpired(error); } }),
  defaultOptions: { queries: { staleTime: 10_000, retry: (count, error) => !(error instanceof GitHubError) && count < 2 } },
});

function App() {
  const [signedIn, setSignedIn] = useState(!!token.get());
  const [reason, setReason] = useState<Error | null>(null);
  const [dark, setDark] = useState(() => (localStorage.getItem('factory-theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark');
  const [menu, setMenu] = useState(false); // on narrow windows, where Carbon hides the header's links
  const [page, ...rest] = useHash().split('/');
  useEffect(() => { document.documentElement.className = dark ? 'cds--g100' : 'cds--white'; }, [dark]);

  const signOut = (why: Error | null = null) => { token.clear(); client.clear(); setReason(why); setSignedIn(false); };
  onExpired = signOut;
  const links = (
    <>
      <HeaderMenuItem href="#/" isActive={!page} onClick={() => setMenu(false)}>Home</HeaderMenuItem>
      <HeaderMenuItem href="#/work" isActive={page === 'work'} onClick={() => setMenu(false)}>Work</HeaderMenuItem>
      <HeaderMenuItem href="#/targets" isActive={page === 'targets'} onClick={() => setMenu(false)}>Targets</HeaderMenuItem>
      <HeaderMenuItem href="#/insights" isActive={page === 'insights'} onClick={() => setMenu(false)}>Insights</HeaderMenuItem>
    </>
  );

  return (
    <>
      <Header aria-label="Factory">
        <SkipToContent />
        {signedIn && <HeaderMenuButton aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} isActive={menu} onClick={() => setMenu(!menu)} />}
        <HeaderName href="#/" prefix="">Factory</HeaderName>
        {signedIn && <HeaderNavigation aria-label="Pages">{links}</HeaderNavigation>}
        <HeaderGlobalBar>
          <HeaderGlobalAction aria-label={dark ? 'Light theme' : 'Dark theme'} tooltipAlignment={signedIn ? 'center' : 'end'} onClick={() => { localStorage.setItem('factory-theme', dark ? 'light' : 'dark'); setDark(!dark); }}>{dark ? <Light size={20} /> : <Asleep size={20} />}</HeaderGlobalAction>
          {signedIn && <HeaderGlobalAction aria-label="Sign out" tooltipAlignment="end" onClick={() => signOut()}><Logout size={20} /></HeaderGlobalAction>}
        </HeaderGlobalBar>
        {signedIn && menu && (
          <SideNav aria-label="Menu" expanded isPersistent={false} onSideNavBlur={() => setMenu(false)} onOverlayClick={() => setMenu(false)}>
            <SideNavItems><HeaderSideNavItems>{links}</HeaderSideNavItems></SideNavItems>
          </SideNav>
        )}
      </Header>
      <Content id="main-content">
        {!signedIn ? <SignIn reason={reason} done={() => { setReason(null); setSignedIn(true); }} /> : page === 'work' ? (rest.length === 3 ? <Story key={rest.join('/')} repo={`${rest[0]}/${rest[1]}`} number={Number(rest[2])} /> : <Work />) : page === 'targets' ? <Targets /> : page === 'insights' ? <Insights /> : <Home />}
      </Content>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={client}><App /></QueryClientProvider></StrictMode>);
