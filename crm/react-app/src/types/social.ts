export type PostStatus =
  | 'draft'
  | 'rendering'
  | 'ready'
  | 'publishing'
  | 'published'
  | 'failed'

export type Platform = 'instagram' | 'facebook' | 'tiktok'

export interface SocialPost {
  id: string
  orgId: string
  agentId: string | null
  listingId: string | null
  // Content
  photos: string[]          // uploaded image URLs
  caption: string | null
  narration: string | null
  voiceId: string | null
  voiceRate: number | null
  voiceUrl: string | null   // synthesized audio URL
  musicTrackId: string | null
  // Timing (seconds per photo frame)
  frameDurations: number[]
  // Output
  videoUrl: string | null
  thumbnailUrl: string | null
  status: PostStatus
  errorMessage: string | null
  // Publishing
  platforms: Platform[]
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface SocialAccount {
  id: string
  orgId: string
  agentId: string | null
  platform: Platform
  handle: string | null
  platformUserId: string | null
  connected: boolean
  connectedAt: string | null
  expiresAt: string | null
}

export interface MusicTrack {
  id: string
  name: string
  style: 'cinematic' | 'luxury' | 'inspirational' | 'upbeat' | 'ambient'
  url: string
  durationSeconds: number
}

export interface RenderProgress {
  progress: number      // 0–100
  state: 'queued' | 'rendering' | 'done' | 'failed'
  videoUrl: string | null
  thumbnailUrl: string | null
  errorMessage: string | null
}

export interface PublishStatus {
  platform: Platform
  state: 'queued' | 'publishing' | 'done' | 'failed'
  errorMessage: string | null
  publishedAt: string | null
}

// Analytics
export interface PostInsights {
  platform: Platform
  views: number
  likes: number
  comments: number
  shares: number
  reach: number
  impressions: number
  engagementRate: number
}

export interface InsightsLeaderboard {
  postId: string
  thumbnailUrl: string | null
  caption: string | null
  totalEngagement: number
  platforms: Platform[]
}

export interface InsightsHashtag {
  tag: string
  postCount: number
  avgEngagement: number
}

export interface InsightsTiming {
  hour: number    // 0–23
  dayOfWeek: number  // 0=Sun … 6=Sat
  avgEngagement: number
}

export interface SocialListParams {
  status?: PostStatus
  listingId?: string
  limit?: number
  offset?: number
}
