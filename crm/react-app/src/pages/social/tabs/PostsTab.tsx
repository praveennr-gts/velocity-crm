import { useState } from 'react'
import { useSocialPosts, useDeletePost } from '@/hooks/useSocial'
import PostCard from '../components/PostCard'
import PostComposer from '../composer/PostComposer'
import type { PostStatus } from '@/types/social'

const STATUS_FILTERS: { value: PostStatus | ''; label: string }[] = [
  { value: '',           label: 'All' },
  { value: 'draft',      label: 'Drafts' },
  { value: 'ready',      label: 'Ready' },
  { value: 'published',  label: 'Published' },
  { value: 'failed',     label: 'Failed' },
]

export default function PostsTab() {
  const [statusFilter, setStatusFilter] = useState<PostStatus | ''>('')
  const [composerOpen, setComposerOpen] = useState(false)
  const [editPostId,   setEditPostId]   = useState<string | null>(null)

  const { data: posts = [], isLoading, isError } = useSocialPosts({
    status: statusFilter || undefined,
    limit:  50,
  })
  const deletePost = useDeletePost()

  function openComposer(postId?: string) {
    setEditPostId(postId ?? null)
    setComposerOpen(true)
  }

  return (
    <div className="p-6">
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex gap-1">
          {STATUS_FILTERS.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setStatusFilter(value)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                statusFilter === value
                  ? 'bg-primary text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button className="btn-primary" onClick={() => openComposer()}>
          + New post
        </button>
      </div>

      {/* Grid */}
      {isError ? (
        <p className="text-sm text-red-500">Failed to load posts.</p>
      ) : isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="card aspect-video bg-gray-100 animate-pulse" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="text-5xl mb-4">🎬</div>
          <p className="text-sm font-medium text-gray-600 mb-1">No posts yet</p>
          <p className="text-xs text-gray-400 mb-5">Create a video post to publish to Instagram, Facebook, or TikTok</p>
          <button className="btn-primary" onClick={() => openComposer()}>Create your first post</button>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onClick={() => openComposer(post.id)}
              onDelete={() => deletePost.mutate(post.id)}
            />
          ))}
        </div>
      )}

      {/* Composer modal */}
      {composerOpen && (
        <PostComposer
          postId={editPostId ?? undefined}
          onClose={() => setComposerOpen(false)}
        />
      )}
    </div>
  )
}
