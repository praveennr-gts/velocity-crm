import { useState } from 'react'
import { socialApi } from '@/api/socialClient'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'

interface Task {
  id: string
  contactId: string
  title: string
  dueAt: string | null
  completedAt: string | null
  createdAt: string
}

function useTasks(contactId: string) {
  return useQuery({
    queryKey: ['tasks', contactId],
    queryFn: () => socialApi.get<Task[]>(`/tasks?contactId=${contactId}`),
    enabled: !!contactId,
  })
}

function fmtDate(iso: string | null) {
  if (!iso) return null
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function isOverdue(dueAt: string | null) {
  if (!dueAt) return false
  return new Date(dueAt) < new Date()
}

interface Props { contactId: string }

export default function TasksTab({ contactId }: Props) {
  const { data: tasks = [], isLoading } = useTasks(contactId)
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [dueAt, setDueAt] = useState('')

  const addTask = useMutation({
    mutationFn: (body: { contactId: string; title: string; dueAt: string | null }) =>
      socialApi.post<Task>('/tasks', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['tasks', contactId] })
      setShowForm(false); setTitle(''); setDueAt('')
    },
  })

  const completeTask = useMutation({
    mutationFn: (id: string) => socialApi.patch<Task>(`/tasks/${id}`, { completedAt: new Date().toISOString() }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks', contactId] }),
  })

  const deleteTask = useMutation({
    mutationFn: (id: string) => socialApi.delete(`/tasks/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks', contactId] }),
  })

  const open      = tasks.filter((t) => !t.completedAt)
  const completed = tasks.filter((t) => !!t.completedAt)

  return (
    <div className="p-6 max-w-xl">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-sm font-semibold text-brand-navy">Tasks</h2>
        {!showForm && (
          <button className="btn-secondary text-xs" onClick={() => setShowForm(true)}>+ Add task</button>
        )}
      </div>

      {showForm && (
        <div className="card p-4 mb-4">
          <div className="flex gap-2 mb-2">
            <input
              className="input flex-1"
              placeholder="Task title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
            <input
              type="date" className="input w-36"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary text-xs" onClick={() => setShowForm(false)}>Cancel</button>
            <button
              className="btn-primary text-xs"
              disabled={!title.trim() || addTask.isPending}
              onClick={() => addTask.mutate({ contactId, title: title.trim(), dueAt: dueAt || null })}
            >
              {addTask.isPending ? 'Adding…' : 'Add'}
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : tasks.length === 0 ? (
        <p className="text-sm text-gray-400">No tasks yet.</p>
      ) : (
        <div className="space-y-4">
          {open.length > 0 && (
            <div className="space-y-2">
              {open.map((t) => (
                <div key={t.id} className="card flex items-center gap-3 px-4 py-3">
                  <button
                    onClick={() => completeTask.mutate(t.id)}
                    className="w-5 h-5 rounded-full border-2 border-gray-300 hover:border-primary flex-shrink-0 transition-colors"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-brand-navy">{t.title}</p>
                    {t.dueAt && (
                      <p className={`text-2xs ${isOverdue(t.dueAt) ? 'text-red-500' : 'text-gray-400'}`}>
                        {isOverdue(t.dueAt) ? 'Overdue · ' : 'Due '}{fmtDate(t.dueAt)}
                      </p>
                    )}
                  </div>
                  <button className="text-2xs text-gray-300 hover:text-red-400" onClick={() => deleteTask.mutate(t.id)}>×</button>
                </div>
              ))}
            </div>
          )}

          {completed.length > 0 && (
            <div>
              <p className="text-2xs font-medium text-gray-400 uppercase tracking-wide mb-2">Completed</p>
              <div className="space-y-1">
                {completed.map((t) => (
                  <div key={t.id} className="flex items-center gap-3 px-4 py-2 opacity-50">
                    <span className="text-green-500 text-sm">✓</span>
                    <p className="text-xs text-gray-500 line-through flex-1">{t.title}</p>
                    <button className="text-2xs text-gray-300 hover:text-red-400" onClick={() => deleteTask.mutate(t.id)}>×</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
