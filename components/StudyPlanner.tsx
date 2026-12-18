'use client'

import { useEffect, useState, useRef, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'

const subjects = [
  'English',
  'Biology',
  'Chemistry',
  'Interview',
  'Bahasa Indonesia',
]
const colors = [
  'bg-sky-500',
  'bg-emerald-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
]
type Task = {
  id: string
  title: string
  category: string
  due_at: string
  completed: boolean
}
type Account = { id: string; email?: string }
const columns = 'id,title,category,due_at,completed'
function localDate(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16)
}

export default function StudyPlanner({
  dashboard = false,
}: {
  dashboard?: boolean
}) {
  const router = useRouter()
  const [account, setAccount] = useState<Account | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    const db = createClient()
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event === 'SIGNED_OUT') {
        setAccount(null)
        router.replace('/login')
      }
      if (session)
        setAccount((prev) =>
          prev && prev.id !== session.user.id ? null : prev,
        )
      if (event === 'SIGNED_IN' && session) setAccount(session.user)
    })
    db.auth
      .getUser()
      .then(({ data: { user }, error }) => {
        if (!active) return
        if (user) setAccount(user)
        else if (error?.status && error.status >= 500) setFailed(true)
        else router.replace('/login')
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [router])
  if (!account)
    return (
      <div className="page-container">
        {failed ? (
          <button className="btn-secondary" onClick={() => location.reload()}>
            Retry sign in
          </button>
        ) : (
          'Loading…'
        )}
      </div>
    )
  return <Board key={account.id} user={account} dashboard={dashboard} />
}

function Board({ user, dashboard }: { user: Account; dashboard: boolean }) {
  const db = createClient()
  const router = useRouter()
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [filter, setFilter] = useState('All')
  const [draft, setDraft] = useState<Task | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let live = true
    async function load() {
      const rows: Task[] = []
      try {
        while (live) {
          const { data, error } = await db
            .from('study_tasks')
            .select(columns)
            .eq('user_id', user.id)
            .order('due_at')
            .order('id')
            .range(rows.length, rows.length + 499)
          if (error) throw error
          rows.push(...data)
          if (data.length < 500) break
        }
        if (live) setTasks(rows)
      } catch (e) {
        if (live)
          setError(
            (e as { code?: string })?.code === 'PGRST205'
              ? 'Task storage is awaiting setup.'
              : 'Could not load tasks. Please retry.',
          )
      }
    }
    load()
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [db, user.id, reload])

  function edit(task?: Task) {
    setDraft(
      task
        ? { ...task, due_at: localDate(new Date(task.due_at)) }
        : {
            id: '',
            title: '',
            category: subjects[0],
            completed: false,
            due_at: localDate(new Date(Date.now() + 3600000)),
          },
    )
    setError('')
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ block: 'nearest' })
      formRef.current?.querySelector('input')?.focus()
    })
  }
  async function change(task: Task, action: 'save' | 'remove' | 'toggle') {
    if (busy || !tasks) return
    if (action === 'remove' && !window.confirm('Delete “' + task.title + '”?'))
      return
    setBusy(true)
    setError('')
    try {
      const table = db.from('study_tasks')
      const fields = {
        title: task.title.trim(),
        category: task.category,
        due_at: new Date(task.due_at).toISOString(),
      }
      const query = !task.id
        ? table.insert({ ...fields, user_id: user.id })
        : (action === 'remove'
            ? table.delete()
            : table.update(
                action === 'toggle' ? { completed: !task.completed } : fields,
              )
          )
            .eq('user_id', user.id)
            .eq('id', task.id)
      const { data, error } = await query.select(columns).single()
      if (error || !data) throw error
      const remaining = tasks.filter((t) => t.id !== data.id)
      setTasks(action === 'remove' ? remaining : [...remaining, data])
      if (action === 'save') {
        setDraft(null)
        setFilter('All')
      }
    } catch {
      setError('Could not save changes. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }
  async function signOut() {
    setBusy(true)
    try {
      const { error } = await db.auth.signOut()
      if (error) throw error
      router.replace('/login')
      router.refresh()
    } catch {
      setError('Could not sign out. Please retry.')
      setBusy(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (draft?.title.trim()) change(draft, 'save')
  }
  const list = tasks ?? []
  const done = list.filter((t) => t.completed).length
  const percent = list.length ? Math.round((done * 100) / list.length) : 0
  const today = localDate(now).slice(0, 10)
  const isToday = (t: Task) => localDate(new Date(t.due_at)).startsWith(today)
  const overdue = (t: Task) =>
    !t.completed && Date.parse(t.due_at) < now.getTime()
  const visible = list
    .filter((t) =>
      filter === 'Today'
        ? isToday(t)
        : filter === 'Open'
          ? !t.completed
          : filter === 'Done'
            ? t.completed
            : true,
    )
    .sort(
      (a, b) =>
        Number(a.completed) - Number(b.completed) ||
        Date.parse(a.due_at) - Date.parse(b.due_at) ||
        a.id.localeCompare(b.id),
    )
  return (
    <div className="page-container max-w-5xl space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1 text-sm font-semibold text-brand-600 dark:text-brand-300">
            {now.toLocaleDateString('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </p>
          <h1 className="page-title">
            {dashboard ? 'Study dashboard' : 'My tasks'}
          </h1>
          <p className="mt-1 truncate text-sm text-slate-500 dark:text-slate-400">
            {user.email}
          </p>
        </div>
        <button
          className="btn-secondary shrink-0"
          onClick={signOut}
          disabled={busy}
        >
          Sign out
        </button>
      </header>
      {tasks && (
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-800 via-blue-700 to-indigo-700 p-6 text-white shadow-card sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium text-blue-100">
                Overall progress
              </h2>
              <p
                className="my-2 text-2xl font-bold sm:text-3xl"
                aria-live="polite"
              >
                {done} of {list.length} complete
              </p>
              <p className="text-sm text-blue-100">
                {list.filter((t) => isToday(t) && !t.completed).length} open
                today · {list.filter(overdue).length} overdue
              </p>
            </div>
            <div className="relative grid h-20 w-20 shrink-0 place-items-center text-xl font-bold sm:h-28 sm:w-28 sm:text-2xl">
              <svg
                aria-hidden="true"
                className="absolute inset-0 -rotate-90"
                viewBox="0 0 100 100"
                fill="none"
                strokeWidth="8"
              >
                <circle cx="50" cy="50" r="44" stroke="white" opacity=".2" />
                <circle
                  cx="50"
                  cy="50"
                  r="44"
                  stroke="#99f6e4"
                  strokeLinecap="round"
                  pathLength="100"
                  strokeDasharray={percent + ' 100'}
                  opacity={percent ? 1 : 0}
                />
              </svg>
              {percent}%
            </div>
          </div>
        </section>
      )}
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-bold">
            {dashboard ? 'Study tasks' : 'Task list'}
          </h2>
          {tasks && !draft && (
            <button
              className="btn-primary"
              disabled={busy}
              onClick={() => edit()}
            >
              + Add task
            </button>
          )}
        </div>
        {draft && (
          <form
            ref={formRef}
            onSubmit={submit}
            className="mt-4 grid gap-4 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800"
          >
            <label>
              <span className="label">Task name</span>
              <input
                className="field"
                required
                maxLength={160}
                placeholder="Practice an interview answer"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <div className="grid gap-3 lg:grid-cols-2">
              <label className="min-w-0">
                <span className="label">Subject</span>
                <select
                  className="field"
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value })
                  }
                >
                  {subjects.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="min-w-0">
                <span className="label">Due date and time (local)</span>
                <input
                  type="datetime-local"
                  required
                  className="field min-w-0 appearance-none"
                  value={draft.due_at}
                  onChange={(e) =>
                    setDraft({ ...draft, due_at: e.target.value })
                  }
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => {
                  setDraft(null)
                  setError('')
                }}
              >
                Cancel
              </button>
              <button
                className="btn-primary"
                disabled={busy || !draft.title.trim()}
              >
                {busy ? 'Saving…' : draft.id ? 'Save changes' : 'Create task'}
              </button>
            </div>
          </form>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 text-sm text-red-600 dark:text-red-300"
          >
            {error}{' '}
            {!tasks && (
              <button
                className="underline"
                onClick={() => {
                  setError('')
                  setReload((n) => n + 1)
                }}
              >
                Retry
              </button>
            )}
          </p>
        )}
        {!tasks && !error && <p className="mt-4">Loading tasks…</p>}
        {tasks && (
          <>
            <div className="my-4 flex flex-wrap gap-1">
              {['All', 'Today', 'Open', 'Done'].map((f) => (
                <button
                  key={f}
                  aria-pressed={filter === f}
                  className={
                    'min-h-11 rounded-xl px-3 text-sm font-semibold ' +
                    (filter === f
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-200'
                      : 'text-slate-500 dark:text-slate-400')
                  }
                  onClick={() => setFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            {!visible.length && !draft && (
              <p className="border-t py-10 text-center text-slate-500 dark:text-slate-400">
                {list.length
                  ? 'No tasks in this view.'
                  : 'Add your first task to start tracking progress.'}
              </p>
            )}
            <ul className="divide-y">
              {visible.map((t) => (
                <li key={t.id} className="flex items-start gap-2 py-4 sm:gap-4">
                  <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-3">
                    <input
                      aria-label={'Complete ' + t.title}
                      type="checkbox"
                      checked={t.completed}
                      disabled={busy || !!draft}
                      onChange={() => change(t, 'toggle')}
                      className="mt-1 h-5 w-5 shrink-0 accent-blue-600"
                    />
                    <span className="min-w-0">
                      <span
                        className={
                          'block break-words font-semibold ' +
                          (t.completed ? 'text-slate-500 line-through' : '')
                        }
                      >
                        {t.title}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={
                              'h-2 w-2 rounded-full ' +
                              colors[subjects.indexOf(t.category)]
                            }
                          />
                          {t.category}
                        </span>
                        <time
                          dateTime={t.due_at}
                          className={
                            overdue(t)
                              ? 'font-semibold text-rose-600 dark:text-rose-300'
                              : ''
                          }
                        >
                          {overdue(t) ? 'Overdue · ' : ''}
                          {new Date(t.due_at).toLocaleString('en-GB', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </time>
                      </span>
                    </span>
                  </label>
                  <div className="flex shrink-0 flex-col text-sm font-medium sm:flex-row">
                    <button
                      disabled={busy || !!draft}
                      className="min-h-11 px-2 text-blue-600 dark:text-blue-300"
                      onClick={() => edit(t)}
                    >
                      Edit
                    </button>
                    <button
                      disabled={busy || !!draft}
                      className="min-h-11 px-2 text-rose-600 dark:text-rose-300"
                      onClick={() => change(t, 'remove')}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <Link
        className="inline-block font-semibold text-brand-600 dark:text-brand-300"
        href={dashboard ? '/todos' : '/dashboard'}
      >
        {dashboard ? 'Open Tasks →' : '← Dashboard'}
      </Link>
    </div>
  )
}
