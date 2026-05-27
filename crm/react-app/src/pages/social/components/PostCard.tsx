import type { SocialPost, Platform } from '@/types/social'

const PLATFORM_COLORS: Record<Platform, string> = {
  instagram: 'bg-pink-50 text-pink-600',
  facebook:  'bg-blue-50 text-blue-600',
  tiktok:    'bg-gray-900 text-white',
}

const STATUS_STYLES: Record<string, string> = {
  draft:      'badge-inactive',
  rendering:  'bg-yellow-50 text-yellow-600',
  ready:      'bg-green-50 text-green-600',
  publishing: 'bg-blue-50 text-blue-500',
  published:  'badge-active',
  failed:     'bg-red-50 text-red-500',
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

interface Props {
  post: SocialPost
  onClick: () => void
  onDelete: () => void
}

export default function PostCard({ post, onClick, onDelete }: Props) {
  return (
    <div
      className="card overflow-hidden cursor-pointer hover:shadow-md transition-shadow group"
      onClick={onClick}
    >
      {/* Thumbnail */}
      <div className="relative aspect-video bg-gray-100">
        {post.thumbnailUrl ? (
          <img
            src={post.thumbnailUrl}
            alt=""
            className="w-full h-full object-cover"
          />
        ) : post.photos[0] ? (
          <img
            src={post.photos[0]}
            alt=""
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-300">
            <span className="text-3xl">🎬</span>
          </div>
        )}

        {/* Status badge overlay */}
        <div className="absolute top-2 left-2">
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-medium ${STATUS_STYLES[post.status] ?? 'badge-inactive'} backdrop-blur-sm`}>
            {post.status === 'rendering' && (
              <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 mr-1 animate-pulse" />
            )}
            {post.status}
          </span>
        </div>

        {/* Delete button */}
        <button
          onClick={(e) => { e.stopPropagation(); onDelete() }}
          className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/50 text-white text-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
        >
          ×
        </button>

        {/* Photos count */}
        {post.photos.length > 1 && (
          <div className="absolute bottom-2 right-2 bg-black/50 text-white text-2xs px-1.5 py-0.5 rounded">
            {post.photos.length} photos
          </div>
        )}
      </div>

      {/* Card body */}
      <div className="p-3">
        {/* Caption */}
        {post.caption ? (
          <p className="text-xs text-gray-700 line-clamp-2 mb-2">{post.caption}</p>
        ) : (
          <p className="text-xs text-gray-300 italic mb-2">No caption</p>
        )}

        {/* Platforms + date */}
        <div className="flex items-center justify-between">
          <div className="flex gap-1">
            {post.platforms.map((p) => (
              <span key={p} className={`px-1.5 py-0.5 rounded text-2xs font-medium ${PLATFORM_COLORS[p]}`}>
                {p === 'instagram' ? 'IG' : p === 'facebook' ? 'FB' : 'TK'}
              </span>
            ))}
            {post.platforms.length === 0 && (
              <span className="text-2xs text-gray-300">No platforms</span>
            )}
          </div>
          <span className="text-2xs text-gray-400">{fmtDate(post.createdAt)}</span>
        </div>
      </div>
    </div>
  )
}
