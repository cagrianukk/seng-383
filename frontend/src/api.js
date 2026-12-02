export const TOKEN_KEY = 'token'

// Korumalı bir istek 401 dönerse (token süresi dolmuş/geçersiz) bu olay yayınlanır;
// App dinleyip kullanıcıyı login sayfasına döndürür (FR-M1-05, FR-M1-07).
export const SESSION_EXPIRED_EVENT = 'session-expired'

export async function login(email, password) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    const message =
      res.status === 401 ? 'E-posta veya şifre hatalı' : data.error || 'Giriş yapılamadı'
    const error = new Error(message)
    error.status = res.status
    throw error
  }

  return data
}

export async function getMe(token) {
  const res = await fetch('/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (!res.ok) {
    throw new Error('Oturum geçersiz')
  }

  const data = await res.json()
  return data.user
}

// Token'ı localStorage'dan alıp istek atar; hata olursa backend'in mesajıyla Error fırlatır.
async function authRequest(path, { method = 'GET', body } = {}) {
  const headers = { Authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}` }
  const isForm = body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'

  const res = await fetch(path, {
    method,
    headers,
    body: body === undefined || isForm ? body : JSON.stringify(body),
  })

  if (res.status === 401) {
    localStorage.removeItem(TOKEN_KEY)
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
  }
  return res
}

async function authFetch(path, options) {
  const res = await authRequest(path, options)

  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    const error = new Error(data.error || 'İstek başarısız oldu')
    error.status = res.status
    throw error
  }
  return data
}

export async function getChildren() {
  const data = await authFetch('/api/children')
  return data.children
}

export async function getSpecialists(childId) {
  const data = await authFetch(`/api/children/${childId}/specialists`)
  return data.specialists
}

export async function linkSpecialist(childId, email, specialistType) {
  const data = await authFetch(`/api/children/${childId}/specialists`, {
    method: 'POST',
    body: { email, specialistType },
  })
  return data.specialist
}

export async function unlinkSpecialist(childId, specialistId) {
  await authFetch(`/api/children/${childId}/specialists/${specialistId}`, { method: 'DELETE' })
}

export async function getTasks(childId) {
  const data = await authFetch(`/api/children/${childId}/tasks`)
  return data.tasks
}

// task: { title, description, area, dueDate } (dueDate 'YYYY-MM-DD')
export async function createTask(childId, task) {
  const data = await authFetch(`/api/children/${childId}/tasks`, {
    method: 'POST',
    body: task,
  })
  return data.task
}

// Çocuk: kendi görevini tamamlandı olarak işaretler (FR-M4-03)
export async function markTaskDone(childId, taskId) {
  const data = await authFetch(`/api/children/${childId}/tasks/${taskId}/done`, { method: 'PATCH' })
  return data.task
}

export async function getEvents(childId, week) {
  const data = await authFetch(`/api/children/${childId}/events?week=${week}`)
  return data.events
}

export async function createEvent(childId, event) {
  const data = await authFetch(`/api/children/${childId}/events`, {
    method: 'POST',
    body: event,
  })
  return data.event
}

// M5 – Uzman notları. Not: { id, entryDate, text, edited, specialistId, specialistName }.
// Çocuk hesabı bu uçlara erişemez (403); notları sadece veli ve bağlı uzman görür.
export async function getEntries(childId) {
  const data = await authFetch(`/api/children/${childId}/entries`)
  return data.entries
}

// entry: { text, entryDate } (entryDate 'YYYY-MM-DD'); sadece bağlı uzman ekler (FR-M5-01)
export async function createEntry(childId, entry) {
  const data = await authFetch(`/api/children/${childId}/entries`, {
    method: 'POST',
    body: entry,
  })
  return data.entry
}

// Notu yazan uzman düzenler; backend notu "edited" yapar (FR-M5-02)
export async function updateEntry(childId, entryId, entry) {
  const data = await authFetch(`/api/children/${childId}/entries/${entryId}`, {
    method: 'PUT',
    body: entry,
  })
  return data.entry
}

export async function getDocuments(childId) {
  const data = await authFetch(`/api/children/${childId}/documents`)
  return data.documents
}

export async function uploadDocument(childId, file) {
  const body = new FormData()
  body.append('file', file)
  const data = await authFetch(`/api/children/${childId}/documents`, { method: 'POST', body })
  return data.document
}

export async function downloadDocument(childId, documentId) {
  const res = await authRequest(`/api/children/${childId}/documents/${documentId}/download`)
  if (!res.ok) {
    throw new Error('Doküman indirilemedi')
  }
  return res.blob()
}

// M7 – Haftalık istatistik: { week, total: { assigned, done, rate }, byArea: [...] }
export async function getStats(childId, week) {
  return authFetch(`/api/children/${childId}/stats?week=${week}`)
}

export async function createSummary(childId, week) {
  const data = await authFetch(`/api/children/${childId}/summaries`, {
    method: 'POST',
    body: { week },
  })
  return data.summary
}

export async function sendSummaryFeedback(summaryId, feedback) {
  const data = await authFetch(`/api/summaries/${summaryId}/feedback`, {
    method: 'POST',
    body: { feedback },
  })
  return data.feedback
}
