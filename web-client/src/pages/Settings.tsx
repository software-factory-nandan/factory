// Settings: the form over settings.json. People with write access save it, as a commit of their own. See specs/web-client.md.
import { useState, type ReactNode } from 'react';
import { Button, Form, HStack, IconButton, InlineLoading, InlineNotification, NumberInput, NumberInputSkeleton, TextInput, TextInputSkeleton, VStack } from '@carbon/react';
import { Reset } from '@carbon/icons-react';
import { RequestError } from '../components/ErrorPage.tsx';
import { PageTitle } from '../components/Page.tsx';
import { Helper } from '../components/parts.tsx';
import { saveSettings, useAction, useMe, useSettings, type SettingsFile } from '../lib/github.ts';
import { logins, MAX_BOBCOINS, problems, settingsText, type Settings } from '../lib/settings.ts';

export function SettingsPage() {
  const file = useSettings();
  if (file.error && !file.data) return <RequestError error={file.error} what="Settings" back={{ text: 'Go to the overview', to: '/' }} onRetry={() => file.refetch()} />;
  return (
    <div className="page">
      <PageTitle title="Settings" text="Limits for every workflow. They are kept in settings.json, and count from the next run." />
      <div className="page-body settings">
        {file.data ? <SettingsForm file={file.data} /> : (
          <VStack gap={7} aria-busy="true"><Group title="Spending"><NumberInputSkeleton /></Group><Group title="Repositories"><TextInputSkeleton /></Group></VStack>
        )}
      </div>
    </div>
  );
}

/** A titled group of settings, as in Carbon's Form story. */
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <VStack gap={5}><h2 className="cds--type-heading-compact-02">{title}</h2>{children}</VStack>
);

function SettingsForm({ file }: { file: SettingsFile }) {
  const canSave = useMe().data?.canRun;
  const save = useAction(saveSettings);
  // What the person changed, with the version of the file they changed it from; undefined while the form shows the file.
  const [draft, setDraft] = useState<{ coins: number; owners: string; from: SettingsFile }>();
  const { coins, owners, from } = draft ?? { coins: file.settings.maxBobcoins, owners: file.settings.owners.join(', '), from: file };
  const next: Settings = { maxBobcoins: coins, owners: logins(owners) };
  const wrong = problems(next);
  const dirty = settingsText(next) !== settingsText(from.settings);
  const change = (part: { coins?: number; owners?: string }) => { save.reset(); setDraft({ coins, owners, from, ...part }); };
  const submit = () => save.mutate([next, from.sha], { onSuccess: () => setDraft(undefined) });
  return (
    <Form aria-label="Settings" onSubmit={(e) => { e.preventDefault(); if (canSave && dirty && !wrong.maxBobcoins && !wrong.owners) submit(); }}>
      <VStack gap={7}>
        <Group title="Spending">
          <NumberInput id="coins" label="Bobcoins a run may spend" min={1} max={MAX_BOBCOINS} step={1} value={coins} readOnly={!canSave} disableWheel
            helperText="Bob stops when he reaches this, even if he is not done." invalid={!!wrong.maxBobcoins} invalidText={wrong.maxBobcoins}
            onChange={(_e, { value }) => change({ coins: value === '' ? NaN : Number(value) })} />
        </Group>
        <Group title="Repositories">
          <TextInput id="owners" labelText="Accounts whose repositories may use the factory" value={owners} readOnly={!canSave} placeholder="octocat, my-team"
            helperText="GitHub accounts or organizations, separated by commas. The App factory-nandan must be installed there too."
            invalid={!!wrong.owners} invalidText={wrong.owners} onChange={(e) => change({ owners: e.target.value })} />
        </Group>
        {save.error && <InlineNotification kind="error" title="Not saved" subtitle={save.error.message} lowContrast hideCloseButton />}
        {canSave === false && <Helper>Changing settings takes write access to the factory's repository.</Helper>}
        {(dirty || save.isPending || save.isSuccess) && (
          <div><HStack gap={5}>
            {(dirty || save.isPending) && <Button type="submit" disabled={save.isPending || !!wrong.maxBobcoins || !!wrong.owners}>Save settings</Button>}
            {dirty && !save.isPending && <IconButton kind="ghost" size="lg" align="top" label="Discard changes" onClick={() => { save.reset(); setDraft(undefined); }}><Reset /></IconButton>}
            {save.isPending && <InlineLoading description="Saving" />}
            {save.isSuccess && !dirty && <InlineLoading status="finished" description="Saved" />}
          </HStack></div>
        )}
      </VStack>
    </Form>
  );
}
