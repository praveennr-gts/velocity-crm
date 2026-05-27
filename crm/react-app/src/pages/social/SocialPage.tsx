import { useState } from 'react'
import PostsTab from './tabs/PostsTab'
import AnalyticsTab from './tabs/AnalyticsTab'
import AccountsTab from './tabs/AccountsTab'

type Tab = 'posts' | 'analytics' | 'accounts'

export default function SocialPage() {
  const [tab, setTab] = useState<Tab>('posts')

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-6 py-4">
        <h1 className="text-base font-semibold text-brand-navy">Social Studio</h1>
        <div className="flex gap-1 mt-3 -mb-4">
          {(['posts', 'analytics', 'accounts'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors capitalize ${
                tab === t
                  ? 'border-primary text-primary'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === 'posts'     && <PostsTab />}
        {tab === 'analytics' && <AnalyticsTab />}
        {tab === 'accounts'  && <AccountsTab />}
      </div>
    </div>
  )
}
