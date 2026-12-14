import { Link } from 'react-router-dom'
import { NAV_ITEMS, ROLE_LABELS } from '../roles'

// Ana sayfadaki kısa açıklamalar; menüdeki her sayfa için bir satır.
const PAGE_DESCRIPTIONS = {
  '/specialists': 'Çocuğunuza uzman bağlayın veya bağı kaldırın.',
  '/children': 'Size bağlı çocukları görün.',
  '/tasks': 'Görev atayın ve atadığınız görevlerin durumunu izleyin.',
  '/my-tasks': 'Sana verilen görevleri gör ve bitirdiklerini işaretle.',
  '/entries': 'Uzman gözlem notlarını görün; uzmansanız not ekleyin.',
  '/schedule': 'Haftalık takvimi görün.',
  '/stats': 'Haftalık görev tamamlanma oranı ve AI özeti.',
  '/documents': 'Rapor ve belgeleri yükleyin, indirin.',
}

// FR-M1-03: her rol sadece kendi sayfalarını görür; ana sayfa bunlara kısa bir giriş verir.
export default function WelcomePage({ user }) {
  const roleLabel = ROLE_LABELS[user.role] || user.role
  const pages = (NAV_ITEMS[user.role] || []).filter((item) => item.to !== '/')

  return (
    <section className="card">
      <h1>
        Hoş geldin, {user.name} ({roleLabel})
      </h1>
      <p className="muted">{user.email}</p>

      {pages.length > 0 && (
        <ul className="list" aria-label="Sayfalar">
          {pages.map((item) => (
            <li key={item.to}>
              <div>
                <Link to={item.to}>
                  <strong>{item.label}</strong>
                </Link>
                <div className="muted small">{PAGE_DESCRIPTIONS[item.to]}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
