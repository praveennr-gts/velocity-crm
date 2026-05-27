import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/api/client'
import type {
  Contact,
  ContactDetail,
  ContactNote,
  ContactPerson,
  ContactListParams,
  ContactStatusDef,
  ContactTypeDef,
  TagDefinition,
  PagedResult,
} from '@/types/contacts'

function buildQuery(params: ContactListParams): string {
  const p = new URLSearchParams()
  if (params.from !== undefined) p.set('from', String(params.from))
  if (params.to   !== undefined) p.set('to',   String(params.to))
  if (params.search)   p.set('search',  params.search)
  if (params.status)   p.set('status',  params.status)
  if (params.agentId)  p.set('agentId', params.agentId)
  if (params.orderBy)  p.set('orderBy', params.orderBy)
  if (params.asc !== undefined) p.set('asc', String(params.asc))
  return p.toString() ? `?${p}` : ''
}

// ── List & detail ─────────────────────────────────────────────────────────────

export function useContacts(params: ContactListParams = {}) {
  return useQuery({
    queryKey: ['contacts', params],
    queryFn: () =>
      api.get<PagedResult<Contact>>(`/contacts${buildQuery(params)}`),
    placeholderData: (prev) => prev,
  })
}

export function useContact(id: string) {
  return useQuery({
    queryKey: ['contacts', id],
    queryFn: () => api.get<ContactDetail>(`/contacts/${id}`),
    enabled: !!id,
  })
}

// ── Lookups ───────────────────────────────────────────────────────────────────

export function useContactStatusDefs() {
  return useQuery({
    queryKey: ['contacts', 'lookup', 'statuses'],
    queryFn: () => api.get<ContactStatusDef[]>('/contacts/lookup/statuses'),
    staleTime: 5 * 60_000,
  })
}

export function useContactTypeDefs() {
  return useQuery({
    queryKey: ['contacts', 'lookup', 'types'],
    queryFn: () => api.get<ContactTypeDef[]>('/contacts/lookup/types'),
    staleTime: 5 * 60_000,
  })
}

export function useTagDefs() {
  return useQuery({
    queryKey: ['contacts', 'lookup', 'tags'],
    queryFn: () => api.get<TagDefinition[]>('/contacts/lookup/tags'),
    staleTime: 5 * 60_000,
  })
}

// ── Contact CRUD ──────────────────────────────────────────────────────────────

export function useCreateContact() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<Contact>) =>
      api.post<Contact>('/contacts', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contacts'] }),
  })
}

export function useUpdateContact(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<Contact>) =>
      api.put<Contact>(`/contacts/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contacts', id] })
      qc.invalidateQueries({ queryKey: ['contacts'] })
    },
  })
}

export function useDeleteContact() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/contacts/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contacts'] }),
  })
}

// ── Notes ─────────────────────────────────────────────────────────────────────

export function useContactNotes(contactId: string, from = 0, to = 20) {
  return useQuery({
    queryKey: ['contacts', contactId, 'notes', from],
    queryFn: () =>
      api.get<PagedResult<ContactNote>>(
        `/contacts/${contactId}/notes?from=${from}&to=${to}`,
      ),
    enabled: !!contactId,
  })
}

export function useAddNote(contactId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: string) =>
      api.post<ContactNote>(`/contacts/${contactId}/notes`, { body }),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['contacts', contactId, 'notes'] }),
  })
}

export function useUpdateNote(contactId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ noteId, body }: { noteId: string; body: string }) =>
      api.put<ContactNote>(`/contacts/${contactId}/notes/${noteId}`, { body }),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['contacts', contactId, 'notes'] }),
  })
}

export function useDeleteNote(contactId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (noteId: string) =>
      api.delete(`/contacts/${contactId}/notes/${noteId}`),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['contacts', contactId, 'notes'] }),
  })
}

// ── People ────────────────────────────────────────────────────────────────────

export function useAddPerson(contactId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<ContactPerson>) =>
      api.post<ContactPerson>(`/contacts/${contactId}/people`, body),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['contacts', contactId] }),
  })
}

export function useUpdatePerson(contactId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ personId, body }: { personId: string; body: Partial<ContactPerson> }) =>
      api.put<ContactPerson>(`/contacts/${contactId}/people/${personId}`, body),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['contacts', contactId] }),
  })
}

export function useDeletePerson(contactId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (personId: string) =>
      api.delete(`/contacts/${contactId}/people/${personId}`),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['contacts', contactId] }),
  })
}

// ── Bulk ──────────────────────────────────────────────────────────────────────

export function useUpdateContactStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: string }) =>
      api.post<{ updated: number }>('/contacts/bulk/status', { contactIds: ids, status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contacts'] }),
  })
}
