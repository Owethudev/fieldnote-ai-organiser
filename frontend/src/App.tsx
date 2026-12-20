import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createNote, getNotes, getTasks, patchTask } from './api'
import type { Note, Priority, Task, TaskPatch } from './api'

const limit = 10_000
const examples = [
  { label: 'Sprint notes', text: 'Sprint planning for the portfolio release. The mobile navigation is ready for review.\n- TODO: Test the mobile navigation\n- TODO: Review the release checklist' },
  { label: 'Community meetup', text: 'The group agreed to hold a free workshop at the library. Projectors are available.\n- TODO: Confirm the room reservation\n- TODO: Draft the event announcement' },
  { label: 'Study session', text: 'We reviewed the API and agreed to pair on the last exercise. The sample project runs locally.\n- TODO: Add an API error-handling example\n- TODO: Share the recap with the group' },
]
const priorities: Priority[] = ['high', 'normal', 'low']
const dateFormat = new Intl.DateTimeFormat('en-ZA', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })

function dateLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date)
}

function errorLabel(error: unknown) {
  return error instanceof Error && error.name !== 'TypeError'
    ? error.message
    : 'The organiser could not reach the server. Please try again.'
}

export default function App() {
  const [notes, setNotes] = useState<Note[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [text, setText] = useState('')
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [noteError, setNoteError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all')
  const textInput = useRef<HTMLTextAreaElement>(null)
  const summaryTitle = useRef<HTMLHeadingElement>(null)
  const showNewSummary = useRef(false)
  const noteInFlight = useRef(false)
  const activeNote = notes.find(note => note.id === activeNoteId)
  const openCount = tasks.filter(task => !task.completed).length
  const shownTasks = tasks.filter(task => filter === 'all' || (filter === 'done' ? task.completed : !task.completed))

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([getNotes(controller.signal), getTasks(controller.signal)]).then(([noteResult, taskResult]) => {
      if (controller.signal.aborted) return
      const recent = [...noteResult.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      setNotes(recent)
      setTasks(taskResult.tasks)
      setActiveNoteId(current => current ?? recent[0]?.id ?? null)
      setLoading(false)
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setLoadError(errorLabel(error))
      setLoading(false)
    })
    return () => controller.abort()
  }, [loadAttempt])

  useEffect(() => {
    if (showNewSummary.current && activeNoteId) {
      showNewSummary.current = false
      summaryTitle.current?.focus()
    }
  }, [activeNoteId])

  function retryLoad() {
    setLoading(true)
    setLoadError('')
    setLoadAttempt(current => current + 1)
  }

  async function submitNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!text.trim() || loading || loadError || noteInFlight.current) return
    noteInFlight.current = true
    setSaving(true)
    setNoteError('')
    try {
      const { note } = await createNote(text.trim())
      showNewSummary.current = true
      setNotes(current => [note, ...current])
      setTasks(current => [...note.tasks, ...current])
      setActiveNoteId(note.id)
      setFilter('all')
      setText('')
      setAnnouncement('Note saved. ' + note.tasks.length + (note.tasks.length === 1 ? ' task added.' : ' tasks added.'))
    } catch (error) {
      setNoteError(errorLabel(error))
    } finally {
      noteInFlight.current = false
      setSaving(false)
    }
  }

  async function updateTask(id: string, changes: TaskPatch) {
    const { task } = await patchTask(id, changes)
    setTasks(current => current.map(item => item.id === id ? task : item))
    setAnnouncement(task.completed ? 'Task saved as done.' : 'Open task saved.')
  }

  return <>
    <a className="skip-link" href="#main">Skip to workspace</a>
    <header className="masthead">
      <div className="site-wrap flex flex-wrap items-center justify-between gap-3">
        <div className="brand"><svg className="brand-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" /></svg> Fieldnote</div>
        <span className="status-tag"><span aria-hidden="true" /> Local workspace</span>
      </div>
    </header>

    <main id="main" className="site-wrap workspace" tabIndex={-1}>
      <section className="hero" aria-labelledby="page-title">
        <div className="overline"><span aria-hidden="true">✦</span> THE NOTES DESK</div>
        <h1 id="page-title">Find the next step <em>in the mess.</em></h1>
        <p>Paste the rough version. Keep the recap and the next steps.</p>
      </section>

      {loading && <p role="status" className="load-info">Loading your workspace…</p>}
      {loadError && <div className="message error" role="alert"><p>{loadError}</p><button type="button" className="secondary" onClick={retryLoad}>Try again</button></div>}
      <div className="screen-reader" role="status" aria-live="polite">{announcement}</div>

      <div className="workspace-grid">
        <section className="panel capture" aria-labelledby="capture-heading">
          <div className="label-line"><span>01</span> CAPTURE</div>
          <h2 id="capture-heading">Add a note</h2>
          <form onSubmit={submitNote}>
            <label className="field-label" htmlFor="note-text">Your notes</label>
            <p id="note-hint" className="hint">Paste your notes. Use <strong>TODO:</strong> to flag action items clearly.</p>
            <textarea id="note-text" ref={textInput} value={text} onChange={event => setText(event.target.value)} required maxLength={limit} rows={7}
              aria-describedby="note-hint" readOnly={saving} placeholder="Paste meeting notes, a transcript or a rough idea…" />
            <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
              <span className="hint">{text.length.toLocaleString('en-ZA')} / {limit.toLocaleString('en-ZA')}</span>
              <button className="primary" type="submit" disabled={loading || saving || !!loadError || !text.trim()}>{saving ? 'Organising…' : 'Organise note'} <svg className="action-arrow" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 12 12 4M6 4h6v6" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
            </div>
            {noteError && <p role="alert" className="message error">{noteError}</p>}
          </form>
          <div className="sample-box">
            <p className="field-label">Try synthetic sample notes</p>
            <div className="flex flex-wrap gap-2">
              {examples.map(sample => <button key={sample.label} type="button" className="secondary" disabled={saving}
                onClick={() => {
                  if (text.trim() && !window.confirm('Replace your current draft with these sample notes?')) return
                  setText(sample.text)
                  setNoteError('')
                  textInput.current?.focus()
                }}>{sample.label}</button>)}
            </div>
          </div>
        </section>

        <div className="work-sheet">
          <section className="panel recap" aria-labelledby="summary-heading">
            <div className="label-line"><span>02</span> RECAP</div>
            <h2 id="summary-heading" ref={summaryTitle} tabIndex={-1}>Note summary</h2>
            {saving && <div className="processing" role="status">
              <span aria-hidden="true">…</span>
              <div><strong>Working through your notes</strong><p>The local model is drafting a recap and suggesting tasks, owners and dates. The first run can take a minute.</p></div>
            </div>}
            {activeNote ? <>
              <div className="summary-copy"><p className="muted-small">Saved {dateLabel(activeNote.createdAt)}</p><p>{activeNote.summary || 'There was no summary in this note.'}</p></div>
              <p className="hint review-hint">AI suggestions can miss details. Check them against your original notes.</p>
              <details className="source"><summary>View original notes</summary><p>{activeNote.text}</p></details>
            </> : saving ? null : <div className="empty-note"><span aria-hidden="true">✦</span><p>Organise a note to see its recap here.</p></div>}
            {notes.length > 1 && <div className="history">
              <label className="field-label" htmlFor="history">Previous notes</label>
              <select id="history" value={activeNoteId ?? ''} onChange={event => setActiveNoteId(event.target.value)}>
                {notes.map((note, index) => <option key={note.id} value={note.id}>{notes.length - index}. {note.text.trim().split(/\r?\n/)[0].slice(0, 58)} · {dateLabel(note.createdAt)}</option>)}
              </select>
            </div>}
          </section>

          <section className="panel tasks-panel" aria-labelledby="task-heading">
            <div className="flex flex-wrap justify-between items-end gap-4">
              <div><div className="label-line"><span>03</span> FOLLOW THROUGH</div><h2 id="task-heading">Task list</h2></div>
              <div className="counts"><span>{openCount} open</span><span>{tasks.length - openCount} done</span></div>
            </div>
            <div className="task-tools">
              <p className="hint">Tasks from all saved notes.</p>
              <label className="filter-label">Show <select value={filter} onChange={event => setFilter(event.target.value as typeof filter)}><option value="all">All tasks</option><option value="open">Open only</option><option value="done">Done only</option></select></label>
            </div>
            {shownTasks.length > 0 ? <ul className="task-list">{shownTasks.map(task => <TaskRow key={task.id} task={task} onUpdate={updateTask} />)}</ul>
              : <p className="task-empty">{loading ? 'Loading tasks…' : loadError ? 'Tasks are unavailable.' : tasks.length === 0 ? 'No tasks yet. Start with a note above.' : 'No tasks match this filter.'}</p>}
          </section>
        </div>
      </div>
    </main>
    <footer className="site-wrap footer"><span>FIELDNOTE</span><p>Your notes are saved to this app’s database. Don’t paste secrets or sensitive information.</p></footer>
  </>
}

function TaskRow({ task, onUpdate }: { task: Task; onUpdate: (id: string, patch: TaskPatch) => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [title, setTitle] = useState(task.title)
  const [owner, setOwner] = useState(task.owner ?? '')
  const [dueDate, setDueDate] = useState(task.dueDate ?? '')
  const [priority, setPriority] = useState(task.priority)
  const editButton = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const busy = useRef(false)

  useEffect(() => {
    if (!editing && restoreFocus.current) {
      restoreFocus.current = false
      editButton.current?.focus()
    }
  }, [editing])

  function finishEditing() {
    restoreFocus.current = true
    setEditing(false)
    setError('')
  }

  async function save(patch: TaskPatch, close = false) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      await onUpdate(task.id, patch)
      if (close) finishEditing()
    } catch (error) {
      setError(errorLabel(error))
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return <li className={task.completed ? 'task-row done' : 'task-row'}>
    <div className="task-row-top">
      <label className="check">
        <input type="checkbox" checked={task.completed} disabled={pending || editing}
          aria-label={'Mark ' + task.title + (task.completed ? ' open' : ' done')}
          onChange={event => { void save({ completed: event.target.checked }) }} />
      </label>
      <div className="task-copy">
        <h3>{task.title}</h3>
        <p className="task-meta"><span className={'priority ' + task.priority}>{task.priority} priority</span><span>{task.owner ?? 'Unassigned'}</span><span>{task.dueDate ? 'Due ' + dateLabel(task.dueDate) : 'No due date'}</span><span>{task.completed ? 'Done' : 'Open'}</span></p>
      </div>
      {!editing && <button type="button" className="secondary" ref={editButton} aria-label={'Edit ' + task.title} disabled={pending}
        onClick={() => { setTitle(task.title); setOwner(task.owner ?? ''); setDueDate(task.dueDate ?? ''); setPriority(task.priority); setError(''); setEditing(true) }}>Edit</button>}
    </div>
    {editing && <form onSubmit={event => {
      event.preventDefault()
      if (title.trim()) void save({ title: title.trim(), owner: owner.trim() || null, dueDate: dueDate || null, priority }, true)
    }} className="edit-form">
      <fieldset disabled={pending} className="edit-grid">
        <label className="field-label">Task title<input autoFocus value={title} onChange={event => setTitle(event.target.value)} required maxLength={200} /></label>
        <label className="field-label">Owner<input value={owner} onChange={event => setOwner(event.target.value)} maxLength={120} /></label>
        <label className="field-label">Due date<input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} /></label>
        <label className="field-label">Priority<select value={priority} onChange={event => setPriority(event.target.value as Priority)}>{priorities.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
        <div className="flex items-center flex-wrap gap-2"><button type="submit" className="primary" disabled={!title.trim()}>{pending ? 'Saving…' : 'Save changes'}</button><button type="button" className="secondary" onClick={finishEditing}>Cancel edit</button></div>
      </fieldset>
    </form>}
    {error && <p role="alert" className="message error">{error}</p>}
  </li>
}
