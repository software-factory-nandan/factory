// Starts the app: the sign-in page, or the factory. See specs/web-client.md.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { GlobalTheme } from '@carbon/react';
import { Shell } from './app/Shell.tsx';
import { SignIn } from './app/SignIn.tsx';
import { queryClient, useSignedIn } from './lib/github.ts';
import { useThemeSetting } from './lib/hooks.ts';
import './styles.scss';
import './overrides.ts';

function App() {
  const { theme } = useThemeSetting();
  return <GlobalTheme theme={theme}>{useSignedIn() ? <HashRouter><Shell /></HashRouter> : <SignIn />}</GlobalTheme>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={queryClient}><App /></QueryClientProvider></StrictMode>,
);
