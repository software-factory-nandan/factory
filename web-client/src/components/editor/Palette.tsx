// What a workflow can still get, in Carbon contained lists: click an entry, or drag it onto the canvas.
import type { ComponentType, DragEvent } from 'react';
import { ContainedList, ContainedListItem, Layer } from '@carbon/react';
import { Add, Bot, DataBase, Send } from '@carbon/icons-react';
import { Helper } from '../parts.tsx';

export const DRAG = 'application/x-factory-step';
/** `id` says what to add: `subagent`, `server`, `mcp:<path>` or `output:<key>`. */
export interface Entry { id: string; label: string }

const ICONS: [string, ComponentType][] = [['subagent', Bot], ['server', Add], ['mcp:', DataBase], ['output:', Send]];
/** ContainedListItem passes these on to its <li>, though its types do not list them. */
const draggable = (id: string): object => ({ draggable: true, onDragStart: (e: DragEvent) => { e.dataTransfer.setData(DRAG, id); e.dataTransfer.effectAllowed = 'copy'; } });

export function Palette({ groups, onAdd }: { groups: { label: string; entries: Entry[] }[]; onAdd: (id: string) => void }) {
  return (
    <aside className="palette" aria-label="Steps to add"><Layer>
      {groups.map((g) => (
        <ContainedList key={g.label} label={g.label} kind="disclosed" size="md">
          {g.entries.map((e) => <ContainedListItem key={e.id} renderIcon={ICONS.find(([prefix]) => e.id.startsWith(prefix))![1]} onClick={() => onAdd(e.id)} {...draggable(e.id)}>{e.label}</ContainedListItem>)}
          {!g.entries.length && <ContainedListItem><Helper>All of them are in the workflow.</Helper></ContainedListItem>}
        </ContainedList>
      ))}
    </Layer></aside>
  );
}
