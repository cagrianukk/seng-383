import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import AiSummaryCard from './AiSummaryCard'
import * as api from '../api'

vi.mock('../api')

const summary = {
  id: 7,
  text: 'Bu hafta 3 görevden 2’si tamamlandı. Yüzme dersine katıldı.',
  readerRole: 'parent',
  weekStart: '2026-11-16',
  sources: [
    { recordType: 'event', recordId: 2, title: 'Yüzme dersi' },
    { recordType: 'task', recordId: 5, title: '10 dakika kitap oku' },
    { recordType: 'entry', recordId: 1, title: 'Uzman notu: 2026-11-17' },
  ],
}

function generate() {
  fireEvent.click(screen.getByRole('button', { name: 'Özet oluştur' }))
}

describe('AiSummaryCard', () => {
  beforeEach(() => {
    api.createSummary.mockResolvedValue(summary)
    api.sendSummaryFeedback.mockImplementation((id, feedback) => Promise.resolve(feedback))
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  test('butona basılmadan özet istenmez', () => {
    render(<AiSummaryCard childId={1} week="2026-11-16" />)

    expect(screen.getByRole('button', { name: 'Özet oluştur' })).toBeInTheDocument()
    expect(api.createSummary).not.toHaveBeenCalled()
    expect(screen.queryByText('AI-generated')).not.toBeInTheDocument()
  })

  test('seçili çocuk ve hafta için özet oluşturur (FR-M8-01)', async () => {
    render(<AiSummaryCard childId={1} week="2026-11-16" />)
    generate()

    expect(await screen.findByText(summary.text)).toBeInTheDocument()
    expect(api.createSummary).toHaveBeenCalledWith(1, '2026-11-16')
  })

  test('özet "AI-generated" etiketiyle ve öneri olarak gösterilir (FR-M8-03)', async () => {
    render(<AiSummaryCard childId={1} week="2026-11-16" />)
    generate()

    expect(await screen.findByText('AI-generated')).toBeInTheDocument()
    expect(screen.getByText(/yapay zekâ tarafından üretilmiş bir öneridir/)).toBeInTheDocument()
  })

  test('kaynak kayıtlar türleriyle listelenir (FR-M8-04)', async () => {
    render(<AiSummaryCard childId={1} week="2026-11-16" />)
    generate()

    const list = await screen.findByRole('list', { name: 'Kaynak kayıtlar' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Etkinlik Yüzme dersi')
    expect(items[1]).toHaveTextContent('Görev 10 dakika kitap oku')
    expect(items[2]).toHaveTextContent('Uzman notu Uzman notu: 2026-11-17')
  })

  test('kaynak yoksa boş mesaj gösterilir', async () => {
    api.createSummary.mockResolvedValue({ ...summary, text: 'Bu hafta için kayıt bulunamadı.', sources: [] })
    render(<AiSummaryCard childId={1} week="2026-11-23" />)
    generate()

    expect(await screen.findByText('Bu hafta için kaynak kayıt yok.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  test('"Faydalı" geri bildirimi gönderilir ve seçili görünür (FR-M8-08)', async () => {
    render(<AiSummaryCard childId={1} week="2026-11-16" />)
    generate()
    await screen.findByText(summary.text)

    fireEvent.click(screen.getByRole('button', { name: 'Faydalı' }))

    expect(await screen.findByText('Geri bildiriminiz kaydedildi.')).toBeInTheDocument()
    expect(api.sendSummaryFeedback).toHaveBeenCalledWith(7, 'helpful')
    expect(screen.getByRole('button', { name: 'Faydalı' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Hatalı' })).toHaveAttribute('aria-pressed', 'false')
  })

  test('geri bildirim sonradan "Hatalı" olarak değiştirilebilir', async () => {
    render(<AiSummaryCard childId={1} week="2026-11-16" />)
    generate()
    await screen.findByText(summary.text)

    fireEvent.click(screen.getByRole('button', { name: 'Faydalı' }))
    await screen.findByText('Geri bildiriminiz kaydedildi.')
    fireEvent.click(screen.getByRole('button', { name: 'Hatalı' }))

    await vi.waitFor(() =>
      expect(screen.getByRole('button', { name: 'Hatalı' })).toHaveAttribute('aria-pressed', 'true')
    )
    expect(api.sendSummaryFeedback).toHaveBeenLastCalledWith(7, 'incorrect')
    expect(screen.getByRole('button', { name: 'Faydalı' })).toHaveAttribute('aria-pressed', 'false')
  })

  test('yeniden oluşturulunca yeni özet gelir ve geri bildirim sıfırlanır', async () => {
    render(<AiSummaryCard childId={1} week="2026-11-16" />)
    generate()
    await screen.findByText(summary.text)
    fireEvent.click(screen.getByRole('button', { name: 'Faydalı' }))
    await screen.findByText('Geri bildiriminiz kaydedildi.')

    api.createSummary.mockResolvedValue({ ...summary, id: 8, text: 'Yeni özet metni.' })
    fireEvent.click(screen.getByRole('button', { name: 'Yeniden oluştur' }))

    expect(await screen.findByText('Yeni özet metni.')).toBeInTheDocument()
    expect(screen.queryByText('Geri bildiriminiz kaydedildi.')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Faydalı' })).toHaveAttribute('aria-pressed', 'false')
  })

  test('AI hatasında (502/503) mesaj gösterilir', async () => {
    api.createSummary.mockRejectedValue(new Error('AI hizmetine ulaşılamadı'))
    render(<AiSummaryCard childId={1} week="2026-11-16" />)
    generate()

    expect(await screen.findByRole('alert')).toHaveTextContent('AI hizmetine ulaşılamadı')
    expect(screen.queryByText('AI-generated')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Özet oluştur' })).toBeEnabled()
  })

  test('geri bildirim hatası gösterilir', async () => {
    api.sendSummaryFeedback.mockRejectedValue(new Error('Özet bulunamadı'))
    render(<AiSummaryCard childId={1} week="2026-11-16" />)
    generate()
    await screen.findByText(summary.text)

    fireEvent.click(screen.getByRole('button', { name: 'Hatalı' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Özet bulunamadı')
  })
})
