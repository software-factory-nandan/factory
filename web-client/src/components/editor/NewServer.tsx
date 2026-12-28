// Describes an MCP server that no workflow uses yet: it becomes a file in shared/mcp/.
import { useState } from 'react';
import { Modal, TextArea, TextInput, VStack } from '@carbon/react';
import { NAME, NAME_RULE, type Server } from '../../lib/edit.ts';

const secure = (url: string) => { try { return new URL(url).protocol === 'https:'; } catch { return false; } };

export function NewServer({ open, taken, onAdd, onClose }: { open: boolean; taken: string[]; onAdd: (server: Server) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [tools, setTools] = useState('');
  const [about, setAbout] = useState('');
  const list = [...new Set(tools.split(/[\s,]+/).filter(Boolean))];
  const wrong = {
    name: name && (!NAME.test(name) ? NAME_RULE : taken.includes(name) ? `There is already a server ${name}.` : ''),
    url: url && !secure(url) && 'An address that starts with https://',
    tools: list.some((t) => !/^[\w.-]+$/.test(t)) && "Only the tools' names, separated by commas.",
  };
  return (
    <Modal open={open} modalHeading="New MCP server" primaryButtonText="Add server" secondaryButtonText="Cancel"
      primaryButtonDisabled={!name || !url || !list.length || !about.trim() || !!wrong.name || !!wrong.url || !!wrong.tools}
      onRequestClose={onClose} onRequestSubmit={() => { onAdd({ name, url, tools: list, about }); onClose(); }}>
      <VStack gap={6}>
        <p className="cds--type-body-01">For a public server that needs no key. The factory's files are public, so never put a key in the address.</p>
        <TextInput id="server-name" labelText="Name" placeholder="my-docs" value={name} data-modal-primary-focus autoComplete="off" invalid={!!wrong.name} invalidText={wrong.name} onChange={(e) => setName(e.target.value)} />
        <TextInput id="server-url" labelText="Address" placeholder="https://mcp.example.com/mcp" value={url} autoComplete="off" invalid={!!wrong.url} invalidText={wrong.url} onChange={(e) => setUrl(e.target.value.trim())} />
        <TextInput id="server-tools" labelText="Tools Bob may use" placeholder="search, read" helperText="Choose only tools that read." value={tools} autoComplete="off" invalid={!!wrong.tools} invalidText={wrong.tools} onChange={(e) => setTools(e.target.value)} />
        <TextArea id="server-about" labelText="What it has, and when Bob should use it" rows={3} value={about} onChange={(e) => setAbout(e.target.value)} />
      </VStack>
    </Modal>
  );
}
