import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { socialApi } from '@/api/socialClient'
import type {
  SocialPost,
  SocialAccount,
  MusicTrack,
  RenderProgress,
  PublishStatus,
  InsightsLeaderboard,
  InsightsHashtag,
  InsightsTiming,
  PostInsights,
  SocialListParams,
  Platform,
} from '@/types/social'

// ── Posts ─────────────────────────────────────────────────────────────────────

export function useSocialPosts(params: SocialListParams = {}) {
  const p = new URLSearchParams()
  if (params.status)    p.set('status',    params.status)
  if (params.listingId) p.set('listingId', params.listingId)
  if (params.limit)     p.set('limit',     String(params.limit))
  if (params.offset)    p.set('offset',    String(params.offset ?? 0))
  const qs = p.toString() ? `?${p}` : ''

  return useQuery({
    queryKey: ['social-posts', params],
    queryFn: () => socialApi.get<SocialPost[]>(`/social-posts${qs}`),
    placeholderData: (prev) => prev,
  })
}

export function useSocialPost(id: string) {
  return useQuery({
    queryKey: ['social-posts', id],
    queryFn: () => socialApi.get<SocialPost>(`/social-posts/${id}`),
    enabled: !!id,
  })
}

export function useCreatePost() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<SocialPost>) =>
      socialApi.post<SocialPost>('/social-posts', body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['social-posts'] }),
  })
}

export function useUpdatePost(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (body: Partial<SocialPost>) =>
      socialApi.patch<SocialPost>(`/social-posts/${id}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['social-posts', id] })
      qc.invalidateQueries({ queryKey: ['social-posts'] })
    },
  })
}

export function useDeletePost() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => socialApi.delete(`/social-posts/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['social-posts'] }),
  })
}

// ── AI generation ─────────────────────────────────────────────────────────────

export function useGenerateCaption(postId: string) {
  return useMutation({
    mutationFn: (params: { tone?: string; length?: string }) =>
      socialApi.post<{ caption: string }>(`/social-posts/${postId}/generate-caption`, params),
  })
}

export function useGenerateNarration(postId: string) {
  return useMutation({
    mutationFn: (params: { tone?: string }) =>
      socialApi.post<{ narration: string }>(`/social-posts/${postId}/generate-narration`, params),
  })
}

export function useSynthesizeVoice(postId: string) {
  return useMutation({
    mutationFn: () =>
      socialApi.post<{ voiceUrl: string }>(`/social-posts/${postId}/synthesize-voice`, {}),
  })
}

// ── Render ────────────────────────────────────────────────────────────────────

export function useRenderPost(postId: string) {
  return useMutation({
    mutationFn: (patternOverride?: string) =>
      socialApi.post<{ jobId: string }>(`/social-posts/${postId}/render`, patternOverride ? { patternOverride } : {}),
  })
}

export function useRenderProgress(postId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['social-posts', postId, 'render-progress'],
    queryFn: () => socialApi.get<RenderProgress>(`/social-posts/${postId}/render-progress`),
    enabled,
    refetchInterval: (query) => {
      const data = query.state.data
      if (!data) return 2000
      return data.state === 'done' || data.state === 'failed' ? false : 2000
    },
  })
}

// ── Publish ───────────────────────────────────────────────────────────────────

export function usePublishPost(postId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (platforms: Platform[]) =>
      socialApi.post<PublishStatus[]>(`/social-posts/${postId}/publish`, { platforms }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['social-posts'] }),
  })
}

export function usePublishStatus(postId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['social-posts', postId, 'publish-status'],
    queryFn: () => socialApi.get<PublishStatus[]>(`/social-posts/${postId}/publish-status`),
    enabled,
    refetchInterval: (query) => {
      const statuses = query.state.data ?? []
      const allDone = statuses.every((s) => s.state === 'done' || s.state === 'failed')
      return allDone ? false : 3000
    },
  })
}

// ── Music ─────────────────────────────────────────────────────────────────────

export function useMusicTracks(style?: string) {
  const qs = style ? `?style=${style}` : ''
  return useQuery({
    queryKey: ['music-tracks', style],
    queryFn: () => socialApi.get<MusicTrack[]>(`/social-marketing/music-tracks${qs}`),
    staleTime: 10 * 60_000,
  })
}

// ── Accounts ──────────────────────────────────────────────────────────────────

export function useSocialAccounts(platform?: Platform) {
  const qs = platform ? `?platform=${platform}` : ''
  return useQuery({
    queryKey: ['social-accounts', platform],
    queryFn: () => socialApi.get<SocialAccount[]>(`/social-accounts${qs}`),
  })
}

export function useDisconnectAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => socialApi.delete(`/social-accounts/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['social-accounts'] }),
  })
}

// ── Analytics ─────────────────────────────────────────────────────────────────

export function usePostInsights(postId: string, platform?: Platform, window?: string) {
  const qs = new URLSearchParams()
  if (platform) qs.set('platform', platform)
  if (window)   qs.set('window',   window)
  return useQuery({
    queryKey: ['social-insights', postId, platform, window],
    queryFn: () =>
      socialApi.get<PostInsights>(`/social-posts/${postId}/insights?${qs}`),
    enabled: !!postId,
    staleTime: 5 * 60_000,
  })
}

export function useInsightsLeaderboard(window?: string, platform?: Platform) {
  const qs = new URLSearchParams()
  if (window)   qs.set('window',   window)
  if (platform) qs.set('platform', platform)
  qs.set('limit', '10')
  return useQuery({
    queryKey: ['social-insights', 'leaderboard', window, platform],
    queryFn: () =>
      socialApi.get<InsightsLeaderboard[]>(`/social-posts/insights/leaderboard?${qs}`),
    staleTime: 5 * 60_000,
  })
}

export function useInsightsHashtags(window?: string) {
  const qs = window ? `?window=${window}&minPosts=2` : '?minPosts=2'
  return useQuery({
    queryKey: ['social-insights', 'hashtags', window],
    queryFn: () =>
      socialApi.get<InsightsHashtag[]>(`/social-posts/insights/hashtags${qs}`),
    staleTime: 5 * 60_000,
  })
}

export function useInsightsTiming(window?: string, platform?: Platform) {
  const qs = new URLSearchParams()
  if (window)   qs.set('window',   window)
  if (platform) qs.set('platform', platform)
  return useQuery({
    queryKey: ['social-insights', 'timing', window, platform],
    queryFn: () =>
      socialApi.get<InsightsTiming[]>(`/social-posts/insights/timing?${qs}`),
    staleTime: 5 * 60_000,
  })
}
