import { useEffect, useState } from 'react'
import { createEntry, getChildren, getEntries, updateEntry } from '../api'

const TEXT_MAX = 2000

// '2026-11-20' → '20.11.2026' (saat dilimi kaymasın diye Date kullanmadan çevrilir)
function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-')
  return `${day}.${month}.${year}`
}

// Yeni notun tarih kutusu bugünle dolu gelir (yerel saat, 'YYYY-MM-DD').
function today() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const emptyForm = () => ({ text: '', entryDate: today() })

// M5: Uzman not ekler ve kendi notunu düzenler (FR-M5-01, FR-M5-02); veli sadece okur (FR-M5-04).
// Çocuk bu sayfaya giremez, menüde de yoktur (FR-M5-03).
export default function EntriesPage({ user }) {
  const isSpecialist = user.role === 'specialist'

  const [children, setChildren] = useState(null) // null: henüz yüklenmedi
  const [childId, setChildId] = useState(null)
  const [entries, setEntries] = useState(null) // null: henüz yüklenmedi
  const [form, setForm] = useState(emptyForm)
  const [loadError, setLoadError] = useState('')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({ text: '', entryDate: '' })
  const [editError, setEditError] = useState('')
  const [editSaving, setEditSaving] = useState(false)

  useEffect(() => {
    getChildren()
      .then((list) => {
        setChildren(list)
        if (list.length > 0) setChildId(list[0].id)
      })
      .catch((err) => setLoadError(err.message))
  }, [])

  useEffect(() => {
    if (childId === null) return
    let ignore = false
    getEntries(childId)
      .then((list) => {
        if (!ignore) setEntries(list)
      })
      .catch((err) => {
        if (!ignore) setLoadError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [childId])

  function updateField(field) {
    return (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }))
  }

  function updateEditField(field) {
    return (event) => setEditForm((prev) => ({ ...prev, [field]: event.target.value }))
  }

  function handleChildChange(event) {
    setChildId(Number(event.target.value))
    setEntries(null)
    setLoadError('')
    setFormError('')
    setNotice('')
    setEditingId(null)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')
    setNotice('')
    setSaving(true)
    try {
      await createEntry(childId, { text: form.text, entryDate: form.entryDate })
      setForm(emptyForm())
      setNotice('Not eklendi.')
      setEntries(await getEntries(childId))
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function startEdit(entry) {
    setEditingId(entry.id)
    setEditForm({ text: entry.text, entryDate: entry.entryDate })
    setEditError('')
    setNotice('')
  }

  function cancelEdit() {
    setEditingId(null)
    setEditError('')
  }

  async function handleEditSubmit(event) {
    event.preventDefault()
    setEditError('')
    setEditSaving(true)
    try {
      const updated = await updateEntry(childId, editingId, {
        text: editForm.text,
        entryDate: editForm.entryDate,
      })
      setEntries((prev) => prev.map((e) => (e.id === updated.id ? updated : e)))
      setEditingId(null)
      setNotice('Not güncellendi.')
    } catch (err) {
      setEditError(err.message)
    } finally {
      setEditSaving(false)
    }
  }

  return (
    <section className="card">
      <h1>Uzman notları</h1>

      {children && children.length === 0 && (
        <p className="muted">Notlarını görebileceğiniz bir çocuk yok.</p>
      )}

      {children && children.length > 1 && (
        <>
          <label htmlFor="entry-child">Çocuk</label>
          <select id="entry-child" value={childId ?? ''} onChange={handleChildChange}>
            {children.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </>
      )}

      {loadError && (
        <p className="error" role="alert">
          {loadError}
        </p>
      )}

      {!isSpecialist && (
        <p className="muted small">Notları sadece çocuğa bağlı uzmanlar ekler ve düzenler.</p>
      )}

      <h2>Notlar</h2>
      {entries === null ? null : entries.length === 0 ? (
        <p className="muted">Henüz not yok.</p>
      ) : (
        <ul className="list" aria-label="Uzman notları">
          {entries.map((entry) => (
            <li key={entry.id}>
              {editingId === entry.id ? (
                <form className="form entry" onSubmit={handleEditSubmit}>
                  <label htmlFor={`edit-text-${entry.id}`}>Notu düzenle</label>
                  <textarea
                    id={`edit-text-${entry.id}`}
                    value={editForm.text}
                    onChange={updateEditField('text')}
                    maxLength={TEXT_MAX}
                    rows={4}
                    required
                  />

                  <label htmlFor={`edit-date-${entry.id}`}>Tarihi düzenle</label>
                  <input
                    id={`edit-date-${entry.id}`}
                    type="date"
                    value={editForm.entryDate}
                    onChange={updateEditField('entryDate')}
                    required
                  />

                  {editError && (
                    <p className="error" role="alert">
                      {editError}
                    </p>
                  )}

                  <div className="entry-actions">
                    <button type="submit" disabled={editSaving}>
                      {editSaving ? 'Kaydediliyor…' : 'Kaydet'}
                    </button>
                    <button type="button" className="secondary" onClick={cancelEdit}>
                      Vazgeç
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="entry">
                    <div className="muted small">
                      {formatDate(entry.entryDate)} · {entry.specialistName}
                    </div>
                    <p className="entry-text">{entry.text}</p>
                  </div>
                  <div className="entry-side">
                    {entry.edited && <span className="badge">Düzenlendi</span>}
                    {isSpecialist && entry.specialistId === user.id && (
                      <button type="button" className="secondary" onClick={() => startEdit(entry)}>
                        Düzenle
                      </button>
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {notice && (
        <p className="success" role="status">
          {notice}
        </p>
      )}

      {isSpecialist && (
        <>
          <h2>Not ekle</h2>
          <form className="form" onSubmit={handleSubmit}>
            <label htmlFor="entry-text">Not</label>
            <textarea
              id="entry-text"
              value={form.text}
              onChange={updateField('text')}
              maxLength={TEXT_MAX}
              rows={4}
              required
            />

            <label htmlFor="entry-date">Tarih</label>
            <input
              id="entry-date"
              type="date"
              value={form.entryDate}
              onChange={updateField('entryDate')}
              required
            />

            {formError && (
              <p className="error" role="alert">
                {formError}
              </p>
            )}

            <button type="submit" disabled={saving || childId === null}>
              {saving ? 'Ekleniyor…' : 'Notu ekle'}
            </button>
          </form>
        </>
      )}
    </section>
  )
}
