import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/api/client'
import type {
  Lead,
  LeadDetail,
  LeadActivity,
  LeadListParams,
  LeadStatusDef,
  LeadTypeDef,
  LeadActivityTypeDef,
  PagedResult,
} from '@/types/leads'

function buildQuery(params: LeadListParams): string {
  const p = new URLSearchParams()
  if (params.from !== undefined)    p.set('from',           String(params.from))
  if (params.to   !== undefined)    p.set('to',             String(params.to))
  if (params.search)                p.set('search',         params.search)
  if (params.leadStatus)            p.set('leadStatus',     params.leadStatus)
  if (params.leadType)              p.set('leadType',       params.leadType)
  if (params.agentId)               p.set('agentId',        params.agentId)
  if (params.workflowStatus)        p.set('workflowStatus', params.workflowStatus)
  if (params.orderBy)               p.set('orderBy',        params.orderBy)
  if (params.asc !== undefined)     p.set('asc',            String(params.asc))
  return p.toString() ? `?${p}` : ''
}

// ── List & detail ─────────────────────────────────────────────────────────────

export function useLeads(params: LeadListParams = {}) {
  return useQuery({
    queryKey: ['leads', params],
    queryFn: () =>
      api.get<PagedResult<Lead>>(`/leads${buildQuery(params)}`),
    placeholderData: (prev) => prev,
  })
}

export function useLead(id: string) {
  return useQuery({
    queryKey: ['leads', id],
    queryFn: () => api.get<LeadDetail>(`/leads/${id}`),
    enabled: !!id,
  })
}

// ── Lookups ───────────────────────────────────────────────────────────────────

export function useLeadStatusDefs() {
  return useQuery({
    queryKey: ['leads', 'lookup', 'statuses'],
    queryFn: () => api.get<LeadStatusDef[]>('/leads/lookup/statuses'),
    staleTime: 5 * 60_000,
  })
}

export function useLeadTypeDefs() {
  return useQuery({
    queryKey: ['leads', 'lookup', 'types'],
    queryFn: () => api.get<LeadTypeDef[]>('/leads/lookup/types'),
    staleTime: 5 * 60_000,
  })
}

export function useLeadActivityTypeDefs() {
  return useQuery({
    queryKey: ['leads', 'lookup', 'activity-types'],
    queryFn: () => api.get<LeadActivityTypeDef[]>('/leads/lookup/activity-types'),
    staleTime: 10 * 60_000,
  })
}

// ── CRUD ──────────────────────────────────────────────────────────────────────

export function useCreateLead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<Lead>) => api.post<Lead>('/leads', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leads'] }),
  })
}

export function useUpdateLead(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<Lead>) => api.put<Lead>(`/leads/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leads', id] })
      qc.invalidateQueries({ queryKey: ['leads'] })
    },
  })
}

export function useDeleteLead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/leads/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leads'] }),
  })
}

export function useAssignLead(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (agentId: string) =>
      api.put<void>(`/leads/${id}/assign`, { agentId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['leads', id] }),
  })
}

// ── Activities ────────────────────────────────────────────────────────────────

export function useLeadActivities(leadId: string, from = 0, to = 50) {
  return useQuery({
    queryKey: ['leads', leadId, 'activities', from],
    queryFn: () =>
      api.get<PagedResult<LeadActivity>>(
        `/leads/${leadId}/activities?from=${from}&to=${to}`,
      ),
    enabled: !!leadId,
  })
}

export function useAddLeadActivity(leadId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: {
      activityTypeCode: number
      comments?: string
      contactId?: string
    }) => api.post<LeadActivity>(`/leads/${leadId}/activities`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leads', leadId, 'activities'] })
      qc.invalidateQueries({ queryKey: ['leads', leadId] })
    },
  })
}
