import { useState } from 'react'
import { createSummary, sendSummaryFeedback } from '../api'

const SOURCE_LABELS = {
  event: 'Etkinlik',
  task: 'Görev',
  entry: 'Uzman notu',
}

const FEEDBACK_OPTIONS = [
  { value: 'helpful', label: 'Faydalı' },
  { value: 'incorrect', label: 'Hatalı' },
]

export default function AiSummaryCard({ childId, week }) {
  const [summary, setSummary] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleGenerate() {
    setError('')
    setLoading(true)
    try {
      setSummary(await createSummary(childId, week))
      setFeedback(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleFeedback(value) {
    setError('')
    try {
      setFeedback(await sendSummaryFeedback(summary.id, value))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section className="ai-summary" aria-label="Haftalık AI özeti">
      <h2>Haftalık özet</h2>

      <button type="button" onClick={handleGenerate} disabled={loading}>
        {loading ? 'Özet oluşturuluyor…' : summary ? 'Yeniden oluştur' : 'Özet oluştur'}
      </button>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {summary && (
        <div className="ai-summary-body">
          <p>
            <span className="badge ai">AI-generated</span>{' '}
            <span className="muted small">
              Bu metin yapay zekâ tarafından üretilmiş bir öneridir. Karar her zaman size aittir.
            </span>
          </p>

          <p className="ai-summary-text">{summary.text}</p>

          <h3>Kaynak kayıtlar</h3>
          {summary.sources.length === 0 ? (
            <p className="muted small">Bu hafta için kaynak kayıt yok.</p>
          ) : (
            <ul className="list" aria-label="Kaynak kayıtlar">
              {summary.sources.map((s) => (
                <li key={`${s.recordType}-${s.recordId}`}>
                  <span>
                    <span className="muted small">{SOURCE_LABELS[s.recordType] || s.recordType}</span> {s.title}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="ai-feedback">
            <span className="muted small">Bu özet nasıldı?</span>
            {FEEDBACK_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={feedback === option.value ? '' : 'secondary'}
                aria-pressed={feedback === option.value}
                onClick={() => handleFeedback(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          {feedback && (
            <p className="success" role="status">
              Geri bildiriminiz kaydedildi.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
