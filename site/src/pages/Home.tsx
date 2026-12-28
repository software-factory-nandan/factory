import { Button, InlineNotification, SkeletonText } from '@carbon/react';
import { Pause, Play, Renew } from '@carbon/react/icons';
import { assign, checkNow, setPaused } from '../github';
import { useAction, useFactory } from '../hooks';
import { ago, duration, isActive, numberOf, type Item } from '../model';
import { ItemLink, Problem, Title } from '../ui';

const MAX_BUILDS = 3; // as in route.js

export function Home() {
  const { items, runs, paused, loading, error } = useFactory();
  const check = useAction(checkNow);
  const pause = useAction(setPaused);
  const working = runs.filter(isActive);
  const builds = working.filter((run) => run.workflow === 'build').length;
  const yours = items.filter((item) => item.status.turn === 'you');
  const next = items.filter((item) => item.status.turn === 'bob' && !item.runs.some(isActive));

  return (
    <>
      <Title
        text="What needs you, and what Bob is doing."
        actions={
          <>
            <Button kind="ghost" size="md" renderIcon={paused ? Play : Pause} disabled={paused === undefined || pause.isPending} onClick={() => pause.mutate(!paused)}>{paused ? 'Resume' : 'Pause'}</Button>
            <Button kind="tertiary" size="md" renderIcon={Renew} disabled={paused !== false || check.isPending} onClick={() => check.mutate(undefined)}>Check now</Button>
          </>
        }
      >
        Home
      </Title>
      <Problem error={error} title="Some of this page could not be loaded" />
      <Problem error={check.error ?? pause.error} />
      {check.isSuccess && <InlineNotification kind="success" lowContrast title="Checking the repositories" subtitle="Bob starts within a minute if there is something to do." onClose={() => { check.reset(); return true; }} />}
      {paused && <InlineNotification kind="warning" lowContrast hideCloseButton title="The factory is paused" subtitle="Bob starts nothing new until you resume. What he is doing now finishes." />}

      <section aria-labelledby="yours">
        <h2 id="yours">Needs you{!loading && ` (${yours.length})`}</h2>
        {loading ? <SkeletonText paragraph lineCount={4} /> : yours.length ? <ul className="rows">{yours.map((item) => <Row key={`${item.repo}${numberOf(item)}`} item={item} />)}</ul> : !error && <p className="empty">Nothing. Everything is either with Bob or done.</p>}
      </section>

      <section aria-labelledby="bob">
        <h2 id="bob">Bob is working{!loading && ` (${working.length})`}</h2>
        <p className="hint">{builds} of {MAX_BUILDS} builds in use.</p>
        {!!working.length && (
          <ul className="rows">
            {working.map((run) => {
              const item = items.find((item) => item.runs.includes(run));
              return (
                <li key={run.id}>
                  <div>{item ? <ItemLink item={item} /> : <span>{run.workflow}</span>}<p>{run.repo}{run.number && ` #${run.number}`} · {item?.status.text ?? 'Bob is working on it'} · {duration(run.started, Date.now())}</p></div>
                  <Button kind="ghost" size="sm" href={run.url} target="_blank" rel="noreferrer">Watch on GitHub</Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!!next.length && <section aria-labelledby="next"><h2 id="next">Up next ({next.length})</h2><ul className="rows">{next.map((item) => <Row key={`${item.repo}${numberOf(item)}`} item={item} />)}</ul></section>}
    </>
  );
}

function Row({ item }: { item: Item }) {
  const { issue, pull, runs, status } = item;
  const give = useAction(() => assign(item.repo, issue!.number));
  const failed = runs[0] && status.text.includes('did not finish');
  const [text, url] = failed ? ['See the run', runs[0].url] : pull ? ['Open pull request', pull.url] : ['Open issue', issue!.url];
  return (
    <li>
      <div>
        <ItemLink item={item} />
        <p>{item.repo} #{numberOf(item)} · {status.text} · {ago((pull ?? issue)!.updated)}</p>
        <Problem error={give.error} />
      </div>
      {status.assign
        ? <Button kind="tertiary" size="sm" disabled={give.isPending} onClick={() => give.mutate(undefined)} aria-label={`Assign to Bob: #${issue!.number}`}>Assign to Bob</Button>
        : <Button kind="ghost" size="sm" href={url} target="_blank" rel="noreferrer">{text}</Button>}
    </li>
  );
}
