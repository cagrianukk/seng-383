import { useEffect, useRef, useState } from 'react'
import { downloadDocument, getChildren, getDocuments, uploadDocument } from '../api'

const MAX_SIZE = 5 * 1024 * 1024

const TYPE_LABELS = {
  'application/pdf': 'PDF',
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
}

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDateTime(iso) {
  const date = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function saveFile(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export default function DocumentsPage() {
  const [children, setChildren] = useState(null)
  const [childId, setChildId] = useState(null)
  const [documents, setDocuments] = useState(null)
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileInput = useRef(null)

  useEffect(() => {
    getChildren()
      .then((list) => {
        setChildren(list)
        if (list.length > 0) setChildId(list[0].id)
      })
      .catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    if (childId === null) return
    let ignore = false
    getDocuments(childId)
      .then((list) => {
        if (!ignore) setDocuments(list)
      })
      .catch((err) => {
        if (!ignore) setError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [childId])

  function handleChildChange(event) {
    setChildId(Number(event.target.value))
    setDocuments(null)
    setError('')
    setNotice('')
  }

  function handleFileChange(event) {
    setFile(event.target.files[0] || null)
    setError('')
    setNotice('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')

    if (!TYPE_LABELS[file.type]) {
      setError('Sadece PDF, PNG veya JPEG dosyası yüklenebilir')
      return
    }
    if (file.size > MAX_SIZE) {
      setError('Dosya en fazla 5 MB olabilir')
      return
    }

    setUploading(true)
    try {
      const uploaded = await uploadDocument(childId, file)
      setDocuments((prev) => [uploaded, ...(prev || [])])
      setFile(null)
      fileInput.current.value = ''
      setNotice('Doküman yüklendi.')
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  async function handleDownload(doc) {
    setError('')
    try {
      saveFile(await downloadDocument(childId, doc.id), doc.fileName)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section className="card">
      <h1>Dokümanlar</h1>

      {children && children.length === 0 && <p className="muted">Henüz bir çocuk kaydı yok.</p>}

      {children && children.length > 1 && (
        <>
          <label htmlFor="document-child">Çocuk</label>
          <select id="document-child" value={childId ?? ''} onChange={handleChildChange}>
            {children.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </>
      )}

      {childId !== null && (
        <>
          <h2>Doküman yükle</h2>
          <form className="form" onSubmit={handleSubmit}>
            <label htmlFor="document-file">Dosya (PDF, PNG veya JPEG, en fazla 5 MB)</label>
            <input
              id="document-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
              ref={fileInput}
              onChange={handleFileChange}
            />

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="success" role="status">
                {notice}
              </p>
            )}

            <button type="submit" disabled={!file || uploading}>
              {uploading ? 'Yükleniyor…' : 'Yükle'}
            </button>
          </form>
        </>
      )}

      {childId !== null && <h2>Yüklenen dokümanlar</h2>}
      {documents === null ? null : documents.length === 0 ? (
        <p className="muted">Henüz doküman yok.</p>
      ) : (
        <ul className="list" aria-label="Yüklenen dokümanlar">
          {documents.map((doc) => (
            <li key={doc.id}>
              <div>
                <strong>{doc.fileName}</strong>
                <div className="muted small">
                  {TYPE_LABELS[doc.fileType] || doc.fileType} · {formatSize(doc.size)} · {doc.uploaderName} ·{' '}
                  {formatDateTime(doc.uploadedAt)}
                </div>
              </div>
              <button type="button" className="secondary" onClick={() => handleDownload(doc)}>
                İndir
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
