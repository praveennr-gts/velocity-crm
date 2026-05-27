import { useState } from 'react'
import { useContactNotes, useAddNote, useUpdateNote, useDeleteNote } from '@/hooks/useContacts'
import type { ContactNote } from '@/types/contacts'

interface Props {
  contactId: string
  initialNotes: ContactNote[]
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export default function NotesTab({ contactId, initialNotes }: Props) {
  const [page, setPage]     = useState(0)
  const [newNote, setNewNote] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editBody, setEditBody] = useState('')

  const PAGE = 20
  const { data, isLoading } = useContactNotes(contactId, page * PAGE, PAGE)
  const notes = data?.items ?? (page === 0 ? initialNotes : [])
  const total = data?.total ?? initialNotes.length
  const pages = Math.ceil(total / PAGE)

  const addNote    = useAddNote(contactId)
  const updateNote = useUpdateNote(contactId)
  const deleteNote = useDeleteNote(contactId)

  async function submitNote() {
    if (!newNote.trim()) return
    await addNote.mutateAsync(newNote.trim())
    setNewNote('')
  }

  async function saveEdit(noteId: string) {
    if (!editBody.trim()) return
    await updateNote.mutateAsync({ noteId, body: editBody.trim() })
    setEditId(null)
  }

  return (
    <div className="p-6 max-w-2xl">
      {/* Add note */}
      <div className="mb-6">
        <textarea
          className="input resize-none min-h-[80px]"
          placeholder="Add a note…"
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submitNote()
          }}
        />
        <div className="flex justify-end mt-2">
          <button
            className="btn-primary text-xs"
            disabled={!newNote.trim() || addNote.isPending}
            onClick={submitNote}
          >
            {addNote.isPending ? 'Saving…' : 'Add note'}
          </button>
        </div>
      </div>

      {/* List */}
      {isLoading && notes.length === 0 ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : notes.length === 0 ? (
        <p className="text-sm text-gray-400">No notes yet.</p>
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              isEditing={editId === note.id}
              editBody={editBody}
              onEdit={() => { setEditId(note.id); setEditBody(note.body) }}
              onEditChange={setEditBody}
              onSave={() => saveEdit(note.id)}
              onCancel={() => setEditId(null)}
              onDelete={() => deleteNote.mutate(note.id)}
              saving={updateNote.isPending}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex items-center justify-between mt-4 text-xs text-gray-500">
          <span>{page * PAGE + 1}–{Math.min((page + 1) * PAGE, total)} of {total}</span>
          <div className="flex gap-1">
            <button className="btn-secondary py-1 px-2 text-2xs disabled:opacity-40" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>‹</button>
            <button className="btn-secondary py-1 px-2 text-2xs disabled:opacity-40" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>›</button>
          </div>
        </div>
      )}
    </div>
  )
}

interface NoteCardProps {
  note: ContactNote
  isEditing: boolean
  editBody: string
  onEdit: () => void
  onEditChange: (v: string) => void
  onSave: () => void
  onCancel: () => void
  onDelete: () => void
  saving: boolean
}

function NoteCard({ note, isEditing, editBody, onEdit, onEditChange, onSave, onCancel, onDelete, saving }: NoteCardProps) {
  return (
    <div className="card p-4">
      {isEditing ? (
        <>
          <textarea
            className="input resize-none min-h-[80px] mb-2"
            value={editBody}
            onChange={(e) => onEditChange(e.target.value)}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <button className="btn-secondary text-xs" onClick={onCancel}>Cancel</button>
            <button className="btn-primary text-xs" disabled={saving || !editBody.trim()} onClick={onSave}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm text-gray-700 whitespace-pre-wrap">{note.body}</p>
          <div className="flex items-center justify-between mt-3">
            <span className="text-2xs text-gray-400">{fmtDate(note.updatedAt)}</span>
            <div className="flex gap-2">
              <button className="text-2xs text-gray-400 hover:text-primary" onClick={onEdit}>Edit</button>
              <button className="text-2xs text-gray-400 hover:text-red-500" onClick={onDelete}>Delete</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
