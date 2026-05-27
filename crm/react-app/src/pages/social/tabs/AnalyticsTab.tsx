import { useState } from 'react'
import {
  useInsightsLeaderboard,
  useInsightsHashtags,
  useInsightsTiming,
} from '@/hooks/useSocial'
import type { Platform } from '@/types/social'

const WINDOWS = ['7d', '30d', 'all'] as const
const PLATFORMS: { value: Platform | ''; label: string }[] = [
  { value: '',          label: 'All platforms' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook',  label: 'Facebook' },
  { value: 'tiktok',    label: 'TikTok' },
]

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function AnalyticsTab() {
  const [window,   setWindow]   = useState<'7d' | '30d' | 'all'>('30d')
  const [platform, setPlatform] = useState<Platform | ''>('')

  const { data: leaderboard = [], isLoading: lLead } = useInsightsLeaderboard(window, platform || undefined)
  const { data: hashtags    = [], isLoading: lHash } = useInsightsHashtags(window)
  const { data: timing      = [], isLoading: lTime } = useInsightsTiming(window, platform || undefined)

  // Build heatmap grid: 7 rows (days) × 24 cols (hours)
  const maxEng = Math.max(...timing.map((t) => t.avgEngagement), 1)
  function cellColor(h: number, d: number) {
    const entry = timing.find((t) => t.hour === h && t.dayOfWeek === d)
    if (!entry) return 'bg-gray-100'
    const intensity = entry.avgEngagement / maxEng
    if (intensity > 0.75) return 'bg-primary opacity-90'
    if (intensity > 0.5)  return 'bg-primary opacity-60'
    if (intensity > 0.25) return 'bg-primary opacity-30'
    return 'bg-primary opacity-10'
  }

  return (
    <div className="p-6 space-y-8">
      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex gap-1">
          {WINDOWS.map((w) => (
            <button
              key={w}
              onClick={() => setWindow(w)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                window === w ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {w === '7d' ? 'Last 7 days' : w === '30d' ? 'Last 30 days' : 'All time'}
            </button>
          ))}
        </div>
        <select
          className="input w-36"
          value={platform}
          onChange={(e) => setPlatform(e.target.value as Platform | '')}
        >
          {PLATFORMS.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
      </div>

      {/* Leaderboard */}
      <section>
        <h2 className="text-xs font-semibold text-brand-navy uppercase tracking-wide mb-3">Top performing posts</h2>
        {lLead ? (
          <div className="space-y-2">
            {[1,2,3].map((i) => <div key={i} className="h-14 bg-gray-100 rounded-lg animate-pulse" />)}
          </div>
        ) : leaderboard.length === 0 ? (
          <p className="text-sm text-gray-400">No data yet.</p>
        ) : (
          <div className="space-y-2">
            {leaderboard.map((item, i) => (
              <div key={item.postId} className="card flex items-center gap-3 p-3">
                <span className="text-xs font-bold text-gray-400 w-5 shrink-0">#{i + 1}</span>
                {item.thumbnailUrl ? (
                  <img src={item.thumbnailUrl} alt="" className="w-10 h-10 rounded object-cover shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded bg-gray-100 flex items-center justify-center text-lg shrink-0">🎬</div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-gray-700 truncate">{item.caption ?? 'No caption'}</p>
                  <div className="flex gap-1 mt-0.5">
                    {item.platforms.map((p) => (
                      <span key={p} className="text-2xs text-gray-400 capitalize">{p}</span>
                    ))}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-brand-navy">{item.totalEngagement.toLocaleString()}</p>
                  <p className="text-2xs text-gray-400">engagements</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Hashtags */}
      <section>
        <h2 className="text-xs font-semibold text-brand-navy uppercase tracking-wide mb-3">Top hashtags</h2>
        {lHash ? (
          <div className="flex flex-wrap gap-2">
            {[1,2,3,4,5].map((i) => <div key={i} className="h-7 w-24 bg-gray-100 rounded-full animate-pulse" />)}
          </div>
        ) : hashtags.length === 0 ? (
          <p className="text-sm text-gray-400">No data yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {hashtags.map((h) => (
              <div key={h.tag} className="flex items-center gap-1.5 bg-indigo-50 text-indigo-700 rounded-full px-3 py-1.5">
                <span className="text-xs font-medium">#{h.tag}</span>
                <span className="text-2xs text-indigo-400">·</span>
                <span className="text-2xs text-indigo-500">{h.avgEngagement.toFixed(0)} avg</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Timing heatmap */}
      <section>
        <h2 className="text-xs font-semibold text-brand-navy uppercase tracking-wide mb-3">Best time to post</h2>
        {lTime ? (
          <div className="h-32 bg-gray-100 rounded-lg animate-pulse" />
        ) : timing.length === 0 ? (
          <p className="text-sm text-gray-400">No timing data yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <div className="inline-grid gap-0.5" style={{ gridTemplateColumns: 'auto repeat(24, minmax(18px,1fr))' }}>
              {/* Header row: hours */}
              <div />
              {Array.from({ length: 24 }, (_, h) => (
                <div key={h} className="text-2xs text-gray-400 text-center pb-1">
                  {h % 6 === 0 ? `${h}h` : ''}
                </div>
              ))}

              {/* Day rows */}
              {DAYS.map((day, d) => (
                <>
                  <div key={day} className="text-2xs text-gray-400 pr-2 flex items-center">{day}</div>
                  {Array.from({ length: 24 }, (_, h) => (
                    <div
                      key={h}
                      title={`${day} ${h}:00`}
                      className={`w-full aspect-square rounded-sm ${cellColor(h, d)}`}
                    />
                  ))}
                </>
              ))}
            </div>
            <p className="text-2xs text-gray-400 mt-2">Darker = higher average engagement</p>
          </div>
        )}
      </section>
    </div>
  )
}
