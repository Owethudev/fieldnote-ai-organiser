export type Priority = 'low' | 'normal' | 'high'

export type Task = {
  id: string
  noteId: string
  title: string
  owner: string | null
  dueDate: string | null
  priority: Priority
  completed: boolean
  createdAt: string
}

export type Note = {
  id: string
  text: string
  summary: string
  createdAt: string
  tasks: Task[]
}

export type TaskPatch = Partial<Pick<Task, 'title' | 'owner' | 'dueDate' | 'priority' | 'completed'>>

async function request<T>(path: string, { method = 'GET', body, signal }: {
  method?: 'GET' | 'POST' | 'PATCH'
  body?: object
  signal?: AbortSignal
} = {}): Promise<T> {
  const response = await fetch('/api' + path, {
    method, signal,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null) as { error?: unknown } | null
    throw new Error(typeof error?.error === 'string' ? error.error : 'The organiser could not reach the server. Please try again.')
  }
  return await response.json() as T
}

export const getNotes = (signal: AbortSignal) => request<{ notes: Note[] }>('/notes', { signal })
export const getTasks = (signal: AbortSignal) => request<{ tasks: Task[] }>('/tasks', { signal })
export const createNote = (text: string) => request<{ note: Note }>('/notes', { method: 'POST', body: { text } })
export const patchTask = (id: string, body: TaskPatch) => request<{ task: Task }>('/tasks/' + encodeURIComponent(id), { method: 'PATCH', body })
