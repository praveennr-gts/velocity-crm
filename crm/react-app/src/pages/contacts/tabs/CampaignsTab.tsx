import { useState } from 'react'

interface Campaign {
  id: string
  name: string
  desc: string
  start: string
  duration: string
  emails: number
  events: number
  completed: number
  active: boolean
}

const SEED: Campaign[] = [
  { id: '1', name: 'Customer - Newly Closed',   desc: 'Congratulate, thank and follow up with a newly closed customer.', start: '2024-03-31', duration: '360 Day(s)', emails: 6, events: 2, completed: 2, active: true  },
  { id: '2', name: 'Happy Anniversary',          desc: 'Wish your contact a Happy Anniversary.',                           start: '2024-04-02', duration: 'Ongoing',    emails: 1, events: 1, completed: 0, active: true  },
  { id: '3', name: 'Happy Birthday',             desc: 'Wish your contact a Happy Birthday.',                              start: '2024-04-02', duration: 'Ongoing',    emails: 1, events: 1, completed: 0, active: true  },
  { id: '4', name: 'Listing Alert',              desc: 'Follow up with an inquiry on a listing.',                          start: '2024-02-21', duration: 'Ongoing',    emails: 5, events: 3, completed: 3, active: false },
  { id: '5', name: 'Buyer - Website Inquiry',    desc: 'Follow up with an inquiry on a listing.',                          start: '2024-12-28', duration: '45 Day(s)',  emails: 5, events: 3, completed: 7, active: false },
]

type SortKey = 'name' | 'start' | 'status'

function fmtStart(d: string) {
  if (!d) return '—'
  const [y, m, day] = d.split('-')
  return `${m}-${day}-${y.slice(2)}`
}

export default function CampaignsTab() {
  const [campaigns, setCampaigns] = useState<Campaign[]>(SEED)
  const [search, setSearch] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('start')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortKey(k); setSortDir('asc') }
  }

  const filtered = campaigns
    .filter((c) => !search || c.name.toLowerCase().includes(search.toLowerCase()) || c.desc.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const d = sortDir === 'asc' ? 1 : -1
      if (sortKey === 'name')   return d * a.name.localeCompare(b.name)
      if (sortKey === 'start')  return d * a.start.localeCompare(b.start)
      if (sortKey === 'status') return d * ((a.active ? 0 : 1) - (b.active ? 0 : 1))
      return 0
    })

  function SortArrow({ k }: { k: SortKey }) {
    if (sortKey !== k) return <span className="ml-1 text-gray-300">↕</span>
    return <span className="ml-1 text-primary">{sortDir === 'asc' ? '↑' : '↓'}</span>
  }

  return (
    <div className="p-6">
      <div className="flex items-center gap-3 mb-4">
        <input
          className="input w-48 text-xs"
          placeholder="Search campaigns…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="flex-1" />
        <button className="btn-secondary text-xs">+ Campaign</button>
      </div>

      <div className="border border-gray-100 rounded-lg overflow-hidden">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-gray-50 text-gray-400 uppercase tracking-wide text-2xs font-semibold">
              <th className="px-4 py-2.5 text-left cursor-pointer whitespace-nowrap" onClick={() => toggleSort('name')}>
                Name<SortArrow k="name" />
              </th>
              <th className="px-4 py-2.5 text-left">Description</th>
              <th className="px-4 py-2.5 text-left cursor-pointer whitespace-nowrap" onClick={() => toggleSort('start')}>
                Start<SortArrow k="start" />
              </th>
              <th className="px-4 py-2.5 text-left whitespace-nowrap">Duration</th>
              <th className="px-4 py-2.5 text-center">Emails</th>
              <th className="px-4 py-2.5 text-center">Events</th>
              <th className="px-4 py-2.5 text-center">Done</th>
              <th className="px-4 py-2.5 text-left cursor-pointer whitespace-nowrap" onClick={() => toggleSort('status')}>
                Status<SortArrow k="status" />
              </th>
              <th className="px-4 py-2.5 w-14" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-gray-400">No campaigns</td>
              </tr>
            ) : filtered.map((c, i) => (
              <tr key={c.id} className={`${i % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'} hover:bg-indigo-50/30 transition-colors`}>
                <td className="px-4 py-2.5 font-medium text-primary whitespace-nowrap">{c.name}</td>
                <td className="px-4 py-2.5 text-gray-600 max-w-xs truncate">{c.desc}</td>
                <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{fmtStart(c.start)}</td>
                <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{c.duration}</td>
                <td className="px-4 py-2.5 text-center text-gray-600">{c.emails}</td>
                <td className="px-4 py-2.5 text-center text-gray-600">{c.events}</td>
                <td className="px-4 py-2.5 text-center text-gray-600">{c.completed}</td>
                <td className="px-4 py-2.5">
                  <span className={c.active ? 'text-gray-600' : 'text-gray-400'}>
                    {c.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-1.5 justify-end">
                    <button
                      title={c.active ? 'Deactivate' : 'Activate'}
                      onClick={() => setCampaigns((p) => p.map((x) => x.id === c.id ? { ...x, active: !x.active } : x))}
                      className={`w-6 h-6 rounded flex items-center justify-center border transition-colors ${
                        c.active
                          ? 'bg-green-500 border-green-500 text-white'
                          : 'bg-gray-50 border-gray-200 text-gray-400 hover:border-green-300'
                      }`}
                    >
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M18.36 6.64a9 9 0 11-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>
                    </button>
                    <button
                      title="Delete"
                      onClick={() => setCampaigns((p) => p.filter((x) => x.id !== c.id))}
                      className="w-6 h-6 rounded flex items-center justify-center border border-gray-200 text-gray-400 hover:border-red-300 hover:text-red-400 transition-colors"
                    >×</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
