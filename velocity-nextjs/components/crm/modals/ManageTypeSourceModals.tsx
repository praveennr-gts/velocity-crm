"use client";
// ManageTypeSourceModals — the Manage Types + Manage Sources modal pair.
//
// Both the Contact Results list and the contact detail page manage the same
// Type/Source option lists, and both already render the same ManageListModal
// component. This wrapper centralizes the *shared presentation* — the icons
// (filled user / globe), titles, the locked core client types, and the
// single-value reassign key — so the two call sites can't drift (they had:
// detail once showed a Tag icon while the list showed the user icon).
//
// Only the parts that genuinely differ are injected by each page: the
// add/rename/delete cascade handlers (the list cascades across every contact
// via the API; detail edits its local list + the current contact) and the
// already-sorted option arrays. The list also passes `contacts` so delete can
// count "N contacts affected" and offer a reassign; detail omits it.
import ManageListModal from './ManageListModal';
import { TYPES } from '@/lib/crm/constants';

interface ManageContact { types?: string[]; source?: string | null; tags?: string[]; groups?: string[] }

export interface ManageTypeSourceModalsProps {
  open: 'types' | 'sources' | null;
  onClose: () => void;
  types: string[];
  sources: string[];
  onAddType: (v: string) => void;
  onRenameType: (oldV: string, newV: string) => void;
  onDeleteType: (v: string, reassignTo?: string) => void;
  onAddSource: (v: string) => void;
  onRenameSource: (oldV: string, newV: string) => void;
  onDeleteSource: (v: string, reassignTo?: string) => void;
  // Supplied by the list (to count affected contacts + offer a reassign on
  // delete); the detail page omits it (single-contact cascade, no count).
  contacts?: ManageContact[];
}

export default function ManageTypeSourceModals({
  open, onClose, types, sources,
  onAddType, onRenameType, onDeleteType,
  onAddSource, onRenameSource, onDeleteSource,
  contacts,
}: ManageTypeSourceModalsProps) {
  return (
    <>
      <ManageListModal
        open={open === 'types'}
        onClose={onClose}
        title="Manage Types"
        icon="TabUser"
        items={types}
        lockedItems={[...TYPES]}
        contacts={contacts}
        contactKey="types"
        onAdd={onAddType}
        onRename={onRenameType}
        onDelete={onDeleteType}
      />
      <ManageListModal
        open={open === 'sources'}
        onClose={onClose}
        title="Manage Sources"
        icon="Globe"
        items={sources}
        contacts={contacts}
        contactKey="source"
        onAdd={onAddSource}
        onRename={onRenameSource}
        onDelete={onDeleteSource}
      />
    </>
  );
}
