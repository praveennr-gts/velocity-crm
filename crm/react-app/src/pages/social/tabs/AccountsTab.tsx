import { useEffect, useRef } from 'react'
import { useSocialAccounts, useDisconnectAccount } from '@/hooks/useSocial'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/stores/auth'
import type { Platform, SocialAccount } from '@/types/social'

const PROVIDER_FOR: Record<Platform, string> = {
  instagram: 'meta',
  facebook: 'meta',
  tiktok: 'tiktok',
}

const PLATFORMS: { id: Platform; label: string; color: string; icon: string }[] = [
  { id: 'instagram', label: 'Instagram', color: 'bg-gradient-to-br from-purple-500 via-pink-500 to-yellow-400', icon: '📷' },
  { id: 'facebook',  label: 'Facebook',  color: 'bg-blue-600',   icon: '👍' },
  { id: 'tiktok',    label: 'TikTok',    color: 'bg-gray-900',   icon: '🎵' },
]

function fmtDate(iso: string | null) {
  if (!iso) return null
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

interface PlatformCardProps {
  platform: { id: Platform; label: string; color: string; icon: string }
  account: SocialAccount | undefined
  onConnect: () => void
  onDisconnect: (id: string) => void
}

function PlatformCard({ platform, account, onConnect, onDisconnect }: PlatformCardProps) {
  const connected = !!account?.connected

  return (
    <div className="card p-5">
      <div className="flex items-start gap-4">
        <div className={`w-12 h-12 rounded-xl ${platform.color} flex items-center justify-center text-xl shrink-0`}>
          {platform.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-brand-navy">{platform.label}</h3>
            {connected ? (
              <span className="badge badge-active">Connected</span>
            ) : (
              <span className="badge badge-inactive">Not connected</span>
            )}
          </div>

          {connected && account ? (
            <>
              {account.handle && (
                <p className="text-xs text-gray-500 mt-0.5">@{account.handle}</p>
              )}
              {account.connectedAt && (
                <p className="text-2xs text-gray-400 mt-0.5">Connected {fmtDate(account.connectedAt)}</p>
              )}
              {account.expiresAt && new Date(account.expiresAt) < new Date(Date.now() + 7 * 86400000) && (
                <p className="text-2xs text-amber-500 mt-0.5">Token expires {fmtDate(account.expiresAt)}</p>
              )}
              <div className="flex gap-2 mt-3">
                <button className="btn-secondary text-xs" onClick={onConnect}>Reconnect</button>
                <button
                  className="btn-ghost text-xs text-red-400 hover:text-red-600"
                  onClick={() => onDisconnect(account.id)}
                >
                  Disconnect
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-gray-400 mt-1">
                Connect your {platform.label} account to publish posts directly.
              </p>
              <button className="btn-primary text-xs mt-3" onClick={onConnect}>
                Connect {platform.label}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AccountsTab() {
  const { data: accounts = [], isLoading } = useSocialAccounts()
  const disconnect = useDisconnectAccount()
  const qc = useQueryClient()
  const user = useAuthStore((s) => s.user)
  const popupRef = useRef<Window | null>(null)

  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      if (!ev.data || ev.data.type !== 'velocity:oauth-complete') return
      popupRef.current?.close()
      qc.invalidateQueries({ queryKey: ['social-accounts'] })
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [qc])

  function handleConnect(platform: Platform) {
    const provider = PROVIDER_FOR[platform] ?? platform
    const url = new URL(`/social/oauth/${provider}/start`, window.location.origin)
    url.searchParams.set('return_to', window.location.href)
    if (user?.orgId)   url.searchParams.set('org_id', user.orgId)
    if (user?.id)      url.searchParams.set('agent_id', user.id)

    const w = 520, h = 640
    const left = Math.round(window.screenX + (window.outerWidth - w) / 2)
    const top  = Math.round(window.screenY + (window.outerHeight - h) / 2)
    popupRef.current = window.open(
      url.toString(),
      'velocity-oauth',
      `popup=yes,width=${w},height=${h},left=${left},top=${top}`,
    )
  }

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="card h-28 bg-gray-50 animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="p-6 max-w-xl space-y-4">
      <p className="text-xs text-gray-500 mb-5">
        Connect your social media accounts to publish posts directly from Velocity CRM.
      </p>

      {PLATFORMS.map((platform) => {
        const account = accounts.find(
          (a) => a.platform === platform.id && a.connected,
        )
        return (
          <PlatformCard
            key={platform.id}
            platform={platform}
            account={account}
            onConnect={() => handleConnect(platform.id)}
            onDisconnect={(id) => disconnect.mutate(id)}
          />
        )
      })}
    </div>
  )
}
