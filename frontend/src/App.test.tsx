import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { Note, Task } from './api'

const task: Task = {
  id: 'task-a', noteId: 'note-a', title: 'Check release', owner: null,
  dueDate: null, priority: 'normal', completed: false, createdAt: '2026-12-19T12:00:00Z',
}
const note: Note = {
  id: 'note-a', text: 'TODO: Check release', summary: 'The release needs a check.',
  createdAt: '2026-12-19T12:00:00Z', tasks: [task],
}
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
function mockApi(handler: (url: string, options?: RequestInit) => Response | Promise<Response> | undefined,
  initial: { notes?: Note[]; tasks?: Task[] } = {}) {
  const fetch = vi.fn(async (url: string, options?: RequestInit) => {
    const response = handler(url, options)
    if (response) return response
    if (url === '/api/notes') return reply({ notes: initial.notes ?? [] })
    if (url === '/api/tasks') return reply({ tasks: initial.tasks ?? [] })
    throw new Error('Unexpected endpoint ' + url)
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}
const ready = () => waitFor(() => expect(screen.queryByText('Loading your workspace…')).not.toBeInTheDocument())
const source = () => screen.getByRole('textbox', { name: 'Your notes' })

afterEach(() => vi.unstubAllGlobals())

describe('Fieldnote workspace', () => {
  it('blocks blank notes and exposes the workspace and empty states', async () => {
    mockApi(() => undefined)
    render(<App />)
    await ready()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Find the next step in the mess.')
    expect(screen.getByRole('link', { name: 'Skip to workspace' })).toHaveAttribute('href', '#main')
    expect(screen.getByText('No tasks yet. Start with a note above.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Organise note' })).toBeDisabled()
    fireEvent.change(source(), { target: { value: '   ' } })
    expect(screen.getByRole('button', { name: 'Organise note' })).toBeDisabled()
  })

  it('posts notes, displays task & summary, and moves focus to the summary', async () => {
    const fetch = mockApi((url, options) => url === '/api/notes' && options?.method === 'POST' ? reply({ note }, 201) : undefined)
    render(<App />)
    await ready()
    fireEvent.change(source(), { target: { value: note.text } })
    fireEvent.click(screen.getByRole('button', { name: 'Organise note' }))
    expect(await screen.findByText(note.summary)).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: task.title })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Note summary' })).toHaveFocus()
    expect(source()).toHaveValue('')
    expect(fetch).toHaveBeenCalledWith('/api/notes', expect.objectContaining({ method: 'POST', body: JSON.stringify({ text: note.text }) }))
  })

  it('shows honest processing feedback without replacing an earlier recap', async () => {
    let resolveSave: (value: Response) => void = () => {}
    const saving = new Promise<Response>(resolve => { resolveSave = resolve })
    const newNote = { ...note, id: 'note-new', summary: 'A new recap.' }
    mockApi((url, options) => url === '/api/notes' && options?.method === 'POST' ? saving : undefined, { notes: [note] })
    render(<App />)
    expect(await screen.findByText(note.summary)).toBeInTheDocument()
    fireEvent.change(source(), { target: { value: 'A second note' } })
    fireEvent.click(screen.getByRole('button', { name: 'Organise note' }))
    expect(screen.getByText('Working through your notes').closest('[role="status"]')).toBeInTheDocument()
    expect(screen.getByText(note.summary)).toBeInTheDocument()
    expect(source()).toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: 'Organising…' })).toBeDisabled()
    resolveSave(reply({ note: newNote }, 201))
    expect(await screen.findByText(newNote.summary)).toBeInTheDocument()
    expect(screen.queryByText('Working through your notes')).not.toBeInTheDocument()
    expect(screen.getByText(/Check them against your original notes/)).toBeInTheDocument()
  })

  it('preserves the draft and shows the server message when save fails', async () => {
    mockApi((url, options) => url === '/api/notes' && options?.method === 'POST' ? reply({ error: 'Not saved yet. Try again.' }, 503) : undefined)
    render(<App />)
    await ready()
    fireEvent.change(source(), { target: { value: note.text } })
    fireEvent.click(screen.getByRole('button', { name: 'Organise note' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved yet. Try again.')
    expect(source()).toHaveValue(note.text)
  })

  it('loads history, switches summaries and lets the user edit task metadata', async () => {
    const earlier = { ...note, id: 'note-b', text: 'Earlier input', summary: 'An older summary.', createdAt: '2026-12-18T12:00:00Z', tasks: [] }
    const next = { ...task, title: 'Review release', owner: 'Lee', dueDate: '2027-01-03', priority: 'high' as const }
    const fetch = mockApi(url => url === '/api/tasks/task-a' ? reply({ task: next }) : undefined, { notes: [earlier, note], tasks: [task] })
    render(<App />)
    expect(await screen.findByText(note.summary)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Previous notes'), { target: { value: earlier.id } })
    expect(screen.getByText(earlier.summary)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit Check release' }))
    fireEvent.change(screen.getByLabelText('Task title'), { target: { value: next.title } })
    fireEvent.change(screen.getByLabelText('Owner'), { target: { value: next.owner } })
    fireEvent.change(screen.getByLabelText('Due date'), { target: { value: next.dueDate } })
    fireEvent.change(screen.getByLabelText('Priority'), { target: { value: next.priority } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('heading', { name: next.title })).toBeInTheDocument()
    const row = within(screen.getByRole('listitem'))
    expect(row.getByText('Lee')).toBeInTheDocument()
    expect(row.getByText('high priority')).toBeInTheDocument()
    expect(row.getByRole('button', { name: 'Edit Review release' })).toHaveFocus()
    expect(fetch).toHaveBeenCalledWith('/api/tasks/task-a', expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ title: next.title, owner: next.owner, dueDate: next.dueDate, priority: next.priority }),
    }))
  })

  it('updates completion and filters from the persisted task list', async () => {
    const fetch = mockApi(url => url === '/api/tasks/task-a' ? reply({ task: { ...task, completed: true } }) : undefined, { tasks: [task] })
    render(<App />)
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Mark Check release done' }))
    expect(await screen.findByRole('checkbox', { name: 'Mark Check release open' })).toBeChecked()
    expect(screen.getByText('0 open')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'open' } })
    expect(screen.getByText('No tasks match this filter.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'done' } })
    expect(await screen.findByRole('checkbox', { name: 'Mark Check release open' })).toBeChecked()
    expect(fetch).toHaveBeenCalledWith('/api/tasks/task-a', expect.objectContaining({ method: 'PATCH', body: '{"completed":true}' }))
  })

  it('recovers the workspace after a failed initial fetch', async () => {
    let first = true
    mockApi(url => {
      if (url === '/api/tasks' && first) {
        first = false
        return reply({ error: 'Database temporarily unavailable.' }, 503)
      }
      return undefined
    }, { tasks: [task] })
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Database temporarily unavailable.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: task.title })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
