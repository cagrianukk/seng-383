import { describe, test, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import WelcomePage from './WelcomePage'

const renderFor = (user) =>
  render(
    <MemoryRouter>
      <WelcomePage user={user} />
    </MemoryRouter>
  )

describe('WelcomePage', () => {
  test('veliye kendi sayfalarını açıklamalarıyla listeler', () => {
    renderFor({ id: 1, name: 'Demo Veli', email: 'parent@example.com', role: 'parent' })

    expect(screen.getByRole('heading', { name: 'Hoş geldin, Demo Veli (Veli)' })).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Sayfalar' })
    expect(within(list).getByRole('link', { name: 'Uzmanlar' })).toHaveAttribute('href', '/specialists')
    expect(within(list).getByText('Rapor ve belgeleri yükleyin, indirin.')).toBeInTheDocument()
    expect(within(list).queryByRole('link', { name: 'Ana sayfa' })).not.toBeInTheDocument()
  })

  test('çocuk sadece kendi iki sayfasını görür', () => {
    renderFor({ id: 3, name: 'Demo Çocuk', email: 'child@example.com', role: 'child' })

    const links = within(screen.getByRole('list', { name: 'Sayfalar' })).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual(['Görevlerim', 'Takvim'])
  })
})
