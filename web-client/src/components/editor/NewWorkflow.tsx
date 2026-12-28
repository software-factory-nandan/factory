// Starts a workflow: its name and what it works on. The rest is done in the editor.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal, RadioButton, RadioButtonGroup, TextInput, VStack } from '@carbon/react';
import { keep } from '../../lib/draft.ts';
import { workflowText } from '../../lib/edit.ts';

const idOf = (title: string) => title.toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^[-\d]+|-+$/g, '');

export function NewWorkflow({ open, taken, onClose }: { open: boolean; taken: string[]; onClose: () => void }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [about, setAbout] = useState('');
  const [numbered, setNumbered] = useState(true);
  const id = idOf(title);
  const used = taken.includes(id);
  const start = () => {
    keep(id, { texts: { [`${id}.md`]: workflowText({ id, title, about, numbered }) }, from: {} });
    onClose();
    navigate(`/workflows/${id}/edit`);
  };
  return (
    <Modal open={open} modalHeading="New workflow" primaryButtonText="Open the editor" secondaryButtonText="Cancel"
      primaryButtonDisabled={!id || used || !about.trim()} onRequestClose={onClose} onRequestSubmit={start}>
      <VStack gap={6}>
        <p className="cds--type-body-01">A new workflow starts only by hand. Nothing is saved until you save it in the editor.</p>
        <TextInput id="new-title" labelText="Name" placeholder="Write the docs" value={title} data-modal-primary-focus autoComplete="off"
          helperText={id ? `Its file is ${id}.md` : 'What Bob does, in a few words'} invalid={used} invalidText={`There is already a workflow ${id}.`} onChange={(e) => setTitle(e.target.value)} />
        <TextInput id="new-about" labelText="What it does" placeholder="Updates the docs after a change." value={about} autoComplete="off" onChange={(e) => setAbout(e.target.value)} />
        <RadioButtonGroup name="new-target" legendText="Works on" orientation="vertical" valueSelected={numbered ? 'one' : 'all'} onChange={(v) => setNumbered(v === 'one')}>
          <RadioButton id="new-one" value="one" labelText="One issue or pull request" />
          <RadioButton id="new-all" value="all" labelText="A whole repository" />
        </RadioButtonGroup>
      </VStack>
    </Modal>
  );
}
