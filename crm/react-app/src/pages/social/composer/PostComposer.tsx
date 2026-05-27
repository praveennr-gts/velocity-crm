import { useState, useEffect, useRef } from 'react'
import {
  useSocialPost, useCreatePost, useUpdatePost,
  useGenerateCaption, useGenerateNarration, useSynthesizeVoice,
  useMusicTracks, useRenderPost, useRenderProgress,
  usePublishPost, usePublishStatus,
} from '@/hooks/useSocial'
import type { Platform, SocialPost } from '@/types/social'

// ─────────────────────────────────────────────────────────────────────────────
// Types & constants
// ─────────────────────────────────────────────────────────────────────────────

const STAGES = [
  { id: 1, label: 'Photos' },
  { id: 2, label: 'Caption' },
  { id: 3, label: 'Narration' },
  { id: 4, label: 'Voice' },
  { id: 5, label: 'Music' },
  { id: 6, label: 'Timing' },
  { id: 7, label: 'Preview' },
  { id: 8, label: 'Publish' },
] as const

const VOICES = [
  { id: 'en-US-JennyNeural',    label: 'Jenny (US Female)' },
  { id: 'en-US-GuyNeural',      label: 'Guy (US Male)' },
  { id: 'en-GB-SoniaNeural',    label: 'Sonia (UK Female)' },
  { id: 'en-AU-NatashaNeural',  label: 'Natasha (AU Female)' },
]

const MUSIC_STYLES = ['cinematic', 'luxury', 'inspirational', 'upbeat', 'ambient'] as const

const PLATFORMS: { id: Platform; label: string }[] = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'facebook',  label: 'Facebook' },
  { id: 'tiktok',    label: 'TikTok' },
]

// ─────────────────────────────────────────────────────────────────────────────
// Main composer
// ─────────────────────────────────────────────────────────────────────────────

interface Props {
  postId?: string
  onClose: () => void
}

export default function PostComposer({ postId, onClose }: Props) {
  const [stage, setStage]     = useState(1)
  const [currentId, setCurrentId] = useState<string | null>(postId ?? null)

  const { data: post } = useSocialPost(currentId ?? '')
  const createPost = useCreatePost()
  const updatePost = useUpdatePost(currentId ?? '')

  // Local draft state (synced to API on next/save)
  const [photos,        setPhotos]        = useState<string[]>([])
  const [caption,       setCaption]       = useState('')
  const [narration,     setNarration]     = useState('')
  const [voiceId,       setVoiceId]       = useState(VOICES[0].id)
  const [voiceRate,     setVoiceRate]     = useState(1.0)
  const [musicTrackId,  setMusicTrackId]  = useState<string | null>(null)
  const [frameDurations, setFrameDurations] = useState<number[]>([])
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>([])

  const [rendering,   setRendering]   = useState(false)
  const [publishing,  setPublishing]  = useState(false)

  // Populate from existing post on load
  useEffect(() => {
    if (post) {
      setPhotos(post.photos ?? [])
      setCaption(post.caption ?? '')
      setNarration(post.narration ?? '')
      setVoiceId(post.voiceId ?? VOICES[0].id)
      setVoiceRate(post.voiceRate ?? 1.0)
      setMusicTrackId(post.musicTrackId ?? null)
      setFrameDurations(post.frameDurations ?? [])
      setSelectedPlatforms(post.platforms ?? [])
    }
  }, [post?.id])

  async function saveCurrentStage() {
    const body: Partial<SocialPost> = {
      photos, caption, narration,
      voiceId, voiceRate,
      musicTrackId: musicTrackId ?? undefined,
      frameDurations,
      platforms: selectedPlatforms,
    }

    if (!currentId) {
      const created = await createPost.mutateAsync(body)
      setCurrentId(created.id)
    } else {
      await updatePost.mutateAsync(body)
    }
  }

  async function goNext() {
    await saveCurrentStage()
    setStage((s) => Math.min(s + 1, 8))
  }

  function goBack() {
    setStage((s) => Math.max(s - 1, 1))
  }

  const canGoNext = (() => {
    switch (stage) {
      case 1: return photos.length > 0
      case 2: return caption.trim().length > 0
      case 3: return true  // narration is optional
      case 4: return true
      case 5: return true
      case 6: return true
      case 7: return !rendering
      case 8: return selectedPlatforms.length > 0
      default: return true
    }
  })()

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-brand-navy">
            {postId ? 'Edit post' : 'New post'} — {STAGES[stage - 1].label}
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>

        {/* Stage indicator */}
        <div className="flex items-center gap-1 px-6 pt-4 pb-0">
          {STAGES.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => currentId && setStage(id)}
              className={`flex-1 text-center ${id <= stage ? 'cursor-pointer' : 'cursor-default'}`}
            >
              <div className={`h-1.5 rounded-full mb-1 transition-colors ${
                id < stage  ? 'bg-primary' :
                id === stage ? 'bg-primary' : 'bg-gray-200'
              }`} />
              <span className={`text-2xs ${id === stage ? 'text-primary font-medium' : 'text-gray-400'}`}>
                {label}
              </span>
            </button>
          ))}
        </div>

        {/* Stage content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {stage === 1 && (
            <PhotosStage photos={photos} onChange={setPhotos} />
          )}
          {stage === 2 && (
            <CaptionStage
              postId={currentId}
              caption={caption}
              onChange={setCaption}
            />
          )}
          {stage === 3 && (
            <NarrationStage
              postId={currentId}
              narration={narration}
              onChange={setNarration}
            />
          )}
          {stage === 4 && (
            <VoiceStage
              voiceId={voiceId}     onVoiceChange={setVoiceId}
              voiceRate={voiceRate} onRateChange={setVoiceRate}
              postId={currentId}
            />
          )}
          {stage === 5 && (
            <MusicStage
              selectedId={musicTrackId}
              onChange={setMusicTrackId}
            />
          )}
          {stage === 6 && (
            <TimingStage
              photos={photos}
              durations={frameDurations}
              onChange={setFrameDurations}
            />
          )}
          {stage === 7 && (
            <PreviewStage
              post={post}
              postId={currentId}
              rendering={rendering}
              onRenderStart={() => setRendering(true)}
              onRenderDone={() => setRendering(false)}
            />
          )}
          {stage === 8 && (
            <PublishStage
              post={post}
              postId={currentId}
              selectedPlatforms={selectedPlatforms}
              onPlatformsChange={setSelectedPlatforms}
              publishing={publishing}
              onPublishStart={() => setPublishing(true)}
              onPublishDone={onClose}
            />
          )}
        </div>

        {/* Footer nav */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100">
          <button
            className="btn-secondary"
            onClick={stage === 1 ? onClose : goBack}
          >
            {stage === 1 ? 'Cancel' : '← Back'}
          </button>

          {stage < 8 ? (
            <button
              className="btn-primary"
              disabled={!canGoNext || createPost.isPending || updatePost.isPending}
              onClick={goNext}
            >
              {createPost.isPending || updatePost.isPending ? 'Saving…' : 'Next →'}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Stage 1: Photos
// ─────────────────────────────────────────────────────────────────────────────

function PhotosStage({ photos, onChange }: { photos: string[]; onChange: (p: string[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)

  function handleFiles(files: FileList | null) {
    if (!files) return
    // In production, upload to server and get URLs back.
    // For now, create object URLs as placeholders.
    const urls = Array.from(files).map((f) => URL.createObjectURL(f))
    onChange([...photos, ...urls])
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">Upload photos for your post. They will be combined into a video.</p>

      <div
        className="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center cursor-pointer hover:border-primary transition-colors"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files) }}
      >
        <input
          ref={inputRef} type="file" multiple accept="image/*"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div className="text-3xl mb-2">📷</div>
        <p className="text-sm text-gray-500">Drag & drop photos or <span className="text-primary">browse</span></p>
        <p className="text-2xs text-gray-400 mt-1">JPG, PNG, WEBP — up to 10 photos</p>
      </div>

      {photos.length > 0 && (
        <div className="grid grid-cols-4 gap-2">
          {photos.map((url, i) => (
            <div key={i} className="relative group aspect-square">
              <img src={url} alt="" className="w-full h-full object-cover rounded-lg" />
              <button
                onClick={() => onChange(photos.filter((_, j) => j !== i))}
                className="absolute top-1 right-1 w-5 h-5 bg-black/60 text-white rounded-full text-xs opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
              >×</button>
              <span className="absolute bottom-1 left-1 bg-black/50 text-white text-2xs px-1 rounded">{i + 1}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Stage 2: Caption
// ─────────────────────────────────────────────────────────────────────────────

function CaptionStage({ postId, caption, onChange }: {
  postId: string | null; caption: string; onChange: (v: string) => void
}) {
  const generate = useGenerateCaption(postId ?? '')
  const [tone, setTone] = useState('professional')

  async function handleGenerate() {
    const res = await generate.mutateAsync({ tone })
    onChange(res.caption)
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-2xs font-medium text-gray-500 mb-2">Caption</label>
        <textarea
          className="input resize-none min-h-[120px]"
          placeholder="Write a compelling caption for your post…"
          value={caption}
          onChange={(e) => onChange(e.target.value)}
        />
        <p className="text-2xs text-gray-400 mt-1">{caption.length} characters</p>
      </div>

      {postId && (
        <div className="card p-4 bg-indigo-50 border-indigo-100">
          <p className="text-xs font-medium text-indigo-700 mb-2">✨ AI-generated caption</p>
          <div className="flex items-center gap-2">
            <select
              className="input flex-1"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
            >
              <option value="professional">Professional</option>
              <option value="luxury">Luxury</option>
              <option value="friendly">Friendly</option>
              <option value="exciting">Exciting</option>
            </select>
            <button
              className="btn-primary whitespace-nowrap"
              disabled={generate.isPending}
              onClick={handleGenerate}
            >
              {generate.isPending ? 'Generating…' : 'Generate'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Stage 3: Narration
// ─────────────────────────────────────────────────────────────────────────────

function NarrationStage({ postId, narration, onChange }: {
  postId: string | null; narration: string; onChange: (v: string) => void
}) {
  const generate = useGenerateNarration(postId ?? '')

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">Write a narration script that will be spoken over your video.</p>
      <div>
        <label className="block text-2xs font-medium text-gray-500 mb-2">Narration script (optional)</label>
        <textarea
          className="input resize-none min-h-[120px]"
          placeholder="Write narration for your video…"
          value={narration}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>

      {postId && (
        <button
          className="btn-secondary"
          disabled={generate.isPending}
          onClick={async () => {
            const res = await generate.mutateAsync({})
            onChange(res.narration)
          }}
        >
          {generate.isPending ? 'Generating…' : '✨ Generate narration'}
        </button>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Stage 4: Voice
// ─────────────────────────────────────────────────────────────────────────────

function VoiceStage({ voiceId, onVoiceChange, voiceRate, onRateChange, postId }: {
  voiceId: string
  onVoiceChange: (v: string) => void
  voiceRate: number
  onRateChange: (v: number) => void
  postId: string | null
}) {
  const synth = useSynthesizeVoice(postId ?? '')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  async function handlePreview() {
    const res = await synth.mutateAsync()
    setPreviewUrl(res.voiceUrl)
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="block text-2xs font-medium text-gray-500 mb-2">Voice</label>
        <div className="grid grid-cols-2 gap-2">
          {VOICES.map((v) => (
            <button
              key={v.id}
              onClick={() => onVoiceChange(v.id)}
              className={`p-3 rounded-xl border text-left text-xs transition-colors ${
                voiceId === v.id
                  ? 'border-primary bg-primary-light text-primary font-medium'
                  : 'border-gray-200 text-gray-600 hover:border-gray-300'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-2xs font-medium text-gray-500 mb-2">
          Speed <span className="text-primary font-semibold">{voiceRate.toFixed(1)}×</span>
        </label>
        <input
          type="range" min={0.5} max={2} step={0.1}
          value={voiceRate}
          onChange={(e) => onRateChange(Number(e.target.value))}
          className="w-full accent-primary"
        />
        <div className="flex justify-between text-2xs text-gray-400 mt-1">
          <span>0.5×</span><span>1.0×</span><span>2.0×</span>
        </div>
      </div>

      {postId && (
        <div className="space-y-2">
          <button
            className="btn-secondary"
            disabled={synth.isPending}
            onClick={handlePreview}
          >
            {synth.isPending ? 'Generating preview…' : '▶ Preview voice'}
          </button>
          {previewUrl && (
            <audio controls src={previewUrl} className="w-full mt-2" />
          )}
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Stage 5: Music
// ─────────────────────────────────────────────────────────────────────────────

function MusicStage({ selectedId, onChange }: { selectedId: string | null; onChange: (id: string | null) => void }) {
  const [style, setStyle] = useState<string>('cinematic')
  const { data: tracks = [], isLoading } = useMusicTracks(style)
  const [playing, setPlaying] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement>(null)

  function togglePlay(url: string) {
    if (playing === url) {
      audioRef.current?.pause()
      setPlaying(null)
    } else {
      if (audioRef.current) {
        audioRef.current.src = url
        audioRef.current.play()
      }
      setPlaying(url)
    }
  }

  return (
    <div className="space-y-4">
      <audio ref={audioRef} onEnded={() => setPlaying(null)} className="hidden" />

      <div className="flex gap-2 flex-wrap">
        {MUSIC_STYLES.map((s) => (
          <button
            key={s}
            onClick={() => setStyle(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium capitalize transition-colors ${
              style === s ? 'bg-primary text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <button
        className={`w-full p-3 rounded-xl border-2 text-xs transition-colors ${
          selectedId === null
            ? 'border-primary bg-primary-light text-primary font-medium'
            : 'border-gray-200 text-gray-500'
        }`}
        onClick={() => onChange(null)}
      >
        No music
      </button>

      {isLoading ? (
        <div className="space-y-2">
          {[1,2,3].map((i) => <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />)}
        </div>
      ) : (
        <div className="space-y-2">
          {tracks.map((track) => (
            <div
              key={track.id}
              onClick={() => onChange(track.id)}
              className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${
                selectedId === track.id
                  ? 'border-primary bg-primary-light'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <button
                onClick={(e) => { e.stopPropagation(); togglePlay(track.url) }}
                className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center text-xs shrink-0"
              >
                {playing === track.url ? '⏸' : '▶'}
              </button>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-brand-navy truncate">{track.name}</p>
                <p className="text-2xs text-gray-400 capitalize">{track.style} · {track.durationSeconds}s</p>
              </div>
              {selectedId === track.id && <span className="text-primary">✓</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Stage 6: Timing
// ─────────────────────────────────────────────────────────────────────────────

function TimingStage({ photos, durations, onChange }: {
  photos: string[]; durations: number[]; onChange: (d: number[]) => void
}) {
  const defaults = photos.map((_, i) => durations[i] ?? 3)

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">Set how long each photo is shown in the video (seconds).</p>
      <div className="space-y-3">
        {photos.map((url, i) => (
          <div key={i} className="flex items-center gap-3">
            <img src={url} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />
            <div className="flex-1">
              <div className="flex items-center justify-between mb-1">
                <span className="text-2xs text-gray-500">Photo {i + 1}</span>
                <span className="text-2xs font-medium text-primary">{defaults[i]}s</span>
              </div>
              <input
                type="range" min={1} max={10} step={0.5}
                value={defaults[i]}
                onChange={(e) => {
                  const next = [...defaults]
                  next[i] = Number(e.target.value)
                  onChange(next)
                }}
                className="w-full accent-primary"
              />
            </div>
          </div>
        ))}
      </div>
      <p className="text-2xs text-gray-400">
        Total duration: {defaults.reduce((a, b) => a + b, 0).toFixed(1)}s
      </p>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Stage 7: Preview (render)
// ─────────────────────────────────────────────────────────────────────────────

function PreviewStage({ post, postId, rendering, onRenderStart, onRenderDone }: {
  post: SocialPost | undefined
  postId: string | null
  rendering: boolean
  onRenderStart: () => void
  onRenderDone: () => void
}) {
  const renderPost  = useRenderPost(postId ?? '')
  const { data: progress } = useRenderProgress(
    postId ?? '',
    rendering || post?.status === 'rendering',
  )

  useEffect(() => {
    if (progress?.state === 'done' || progress?.state === 'failed') {
      onRenderDone()
    }
  }, [progress?.state])

  async function startRender() {
    onRenderStart()
    await renderPost.mutateAsync(undefined)
  }

  const videoUrl = progress?.videoUrl ?? post?.videoUrl
  const pct      = progress?.progress ?? (post?.status === 'rendering' ? 0 : post?.videoUrl ? 100 : 0)

  return (
    <div className="space-y-5">
      {videoUrl ? (
        <div>
          <p className="text-2xs font-medium text-gray-500 mb-2">Rendered video</p>
          <video controls src={videoUrl} className="w-full rounded-xl bg-black" />
        </div>
      ) : rendering || post?.status === 'rendering' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-600">Rendering video…</p>
            <span className="text-xs font-medium text-primary">{pct}%</span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-2">
            <div
              className="bg-primary h-2 rounded-full transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-2xs text-gray-400">This may take 1–3 minutes</p>
        </div>
      ) : (
        <div className="flex flex-col items-center py-8 text-center">
          <div className="text-4xl mb-3">🎬</div>
          <p className="text-sm text-gray-600 mb-1">Ready to render</p>
          <p className="text-xs text-gray-400 mb-5">
            Your photos, narration, voice, and music will be combined into a video.
          </p>
          <button className="btn-primary" disabled={!postId} onClick={startRender}>
            Render video
          </button>
        </div>
      )}

      {progress?.state === 'failed' && (
        <div className="card p-4 border-red-100 bg-red-50">
          <p className="text-xs text-red-600">{progress.errorMessage ?? 'Render failed. Please try again.'}</p>
          <button className="btn-danger text-xs mt-2" onClick={startRender}>Retry</button>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Stage 8: Publish
// ─────────────────────────────────────────────────────────────────────────────

function PublishStage({ post, postId, selectedPlatforms, onPlatformsChange, publishing, onPublishStart, onPublishDone }: {
  post: SocialPost | undefined
  postId: string | null
  selectedPlatforms: Platform[]
  onPlatformsChange: (p: Platform[]) => void
  publishing: boolean
  onPublishStart: () => void
  onPublishDone: () => void
}) {
  const publishPost = usePublishPost(postId ?? '')
  const { data: publishStatuses = [] } = usePublishStatus(postId ?? '', publishing)

  useEffect(() => {
    if (publishing && publishStatuses.every((s) => s.state === 'done' || s.state === 'failed')) {
      onPublishDone()
    }
  }, [publishStatuses, publishing])

  async function handlePublish() {
    if (!postId || selectedPlatforms.length === 0) return
    onPublishStart()
    await publishPost.mutateAsync(selectedPlatforms)
  }

  function togglePlatform(p: Platform) {
    onPlatformsChange(
      selectedPlatforms.includes(p)
        ? selectedPlatforms.filter((x) => x !== p)
        : [...selectedPlatforms, p],
    )
  }

  const isReady = post?.status === 'ready' || !!post?.videoUrl

  return (
    <div className="space-y-5">
      {/* Platform selection */}
      <div>
        <p className="text-xs font-medium text-gray-600 mb-3">Select platforms to publish to</p>
        <div className="space-y-2">
          {PLATFORMS.map(({ id, label }) => {
            const status = publishStatuses.find((s) => s.platform === id)
            const active = selectedPlatforms.includes(id)

            return (
              <label
                key={id}
                className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-colors ${
                  active ? 'border-primary bg-primary-light' : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => togglePlatform(id)}
                  className="accent-primary"
                />
                <span className="text-sm font-medium text-brand-navy flex-1">{label}</span>
                {status && (
                  <span className={`text-2xs font-medium capitalize ${
                    status.state === 'done'   ? 'text-green-600' :
                    status.state === 'failed' ? 'text-red-500'   : 'text-gray-400'
                  }`}>
                    {status.state}
                  </span>
                )}
              </label>
            )
          })}
        </div>
      </div>

      {/* Status / action */}
      {post?.status === 'published' ? (
        <div className="card p-4 bg-green-50 border-green-100 text-center">
          <p className="text-sm font-medium text-green-700">Published successfully!</p>
        </div>
      ) : !isReady ? (
        <div className="card p-4 bg-amber-50 border-amber-100">
          <p className="text-xs text-amber-700">
            You need to render a preview (stage 7) before publishing.
          </p>
        </div>
      ) : publishing ? (
        <div className="space-y-2">
          {publishStatuses.map((s) => (
            <div key={s.platform} className="flex items-center justify-between text-xs">
              <span className="capitalize text-gray-600">{s.platform}</span>
              <span className={`font-medium capitalize ${
                s.state === 'done'   ? 'text-green-600' :
                s.state === 'failed' ? 'text-red-500'   : 'text-gray-400'
              }`}>{s.state}</span>
            </div>
          ))}
        </div>
      ) : (
        <button
          className="btn-primary w-full"
          disabled={selectedPlatforms.length === 0 || !isReady || publishPost.isPending}
          onClick={handlePublish}
        >
          {publishPost.isPending ? 'Queueing…' : `Publish to ${selectedPlatforms.length} platform${selectedPlatforms.length !== 1 ? 's' : ''}`}
        </button>
      )}
    </div>
  )
}
