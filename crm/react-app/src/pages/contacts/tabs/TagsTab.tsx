import { useTagDefs } from '@/hooks/useContacts'
import { api } from '@/api/client'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ContactDetail, TagDefinition } from '@/types/contacts'

interface Props { contact: ContactDetail }

export default function TagsTab({ contact }: Props) {
  const { data: allTags = [] } = useTagDefs()
  const qc = useQueryClient()

  const assign = useMutation({
    mutationFn: (tagId: string) =>
      api.post<void>(`/contacts/${contact.id}/tags/${tagId}`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contacts', contact.id] }),
  })

  const unassign = useMutation({
    mutationFn: (tagId: string) =>
      api.delete(`/contacts/${contact.id}/tags/${tagId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contacts', contact.id] }),
  })

  const assignedIds = new Set(contact.tags.map((t: TagDefinition) => t.id))

  return (
    <div className="p-6 max-w-xl">
      <h2 className="text-sm font-semibold text-brand-navy mb-4">Tags</h2>

      {/* Assigned tags */}
      {contact.tags.length > 0 && (
        <div className="mb-5">
          <p className="text-2xs font-medium text-gray-400 uppercase tracking-wide mb-2">Assigned</p>
          <div className="flex flex-wrap gap-2">
            {contact.tags.map((tag: TagDefinition) => (
              <div key={tag.id} className="flex items-center gap-1 badge badge-new pr-1">
                <span>{tag.name}</span>
                <button
                  onClick={() => unassign.mutate(tag.id)}
                  className="w-4 h-4 rounded-full hover:bg-indigo-200 flex items-center justify-center text-2xs"
                >×</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Available tags */}
      <div>
        <p className="text-2xs font-medium text-gray-400 uppercase tracking-wide mb-2">Available</p>
        {allTags.length === 0 ? (
          <p className="text-sm text-gray-400">No tags defined for this org.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {allTags
              .filter((t) => !assignedIds.has(t.id))
              .map((tag) => (
                <button
                  key={tag.id}
                  onClick={() => assign.mutate(tag.id)}
                  disabled={assign.isPending}
                  className="badge badge-inactive hover:bg-gray-200 transition-colors cursor-pointer"
                >
                  + {tag.name}
                </button>
              ))}
          </div>
        )}
      </div>
    </div>
  )
}
