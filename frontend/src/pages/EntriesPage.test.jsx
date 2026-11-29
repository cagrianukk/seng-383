import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import EntriesPage from './EntriesPage'
import * as api from '../api'

vi.mock('../api')

const specialist = { id: 2, name: 'Demo Uzman', role: 'specialist' }
const otherSpecialist = { id: 4, name: 'Demo Öğretmen', role: 'specialist' }
const parent = { id: 1, name: 'Demo Veli', role: 'parent' }

const myEntry = {
  id: 10,
  entryDate: '2026-11-25',
  text: 'Grup oyununda sırasını bekledi.',
  edited: false,
  specialistId: 2,
  specialistName: 'Demo Uzman',
}
const myEditedEntry = {
  id: 11,
  entryDate: '2026-11-23',
  text: 'Göz teması kurdu.',
  edited: true,
  specialistId: 2,
  specialistName: 'Demo Uzman',
}
const othersEntry = {
  id: 12,
  entryDate: '2026-11-24',
  text: 'Derse katılımı iyiydi.',
  edited: false,
  specialistId: 4,
  specialistName: 'Demo Öğretmen',
}

function itemFor(text) {
  const list = screen.getByRole('list', { name: 'Uzman notları' })
  return within(list)
    .getAllByRole('listitem')
    .find((li) => within(li).queryByText(text))
}

describe('EntriesPage', () => {
  beforeEach(() => {
    api.getChildren.mockResolvedValue([{ id: 1, name: 'Demo Çocuk' }])
    api.getEntries.mockResolvedValue([myEntry, othersEntry, myEditedEntry])
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  test('notları tarih, uzman adı ve metinle sırayla listeler (FR-M5-04)', async () => {
    render(<EntriesPage user={specialist} />)

    const list = await screen.findByRole('list', { name: 'Uzman notları' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)

    expect(items[0]).toHaveTextContent('25.11.2026 · Demo Uzman')
    expect(items[0]).toHaveTextContent('Grup oyununda sırasını bekledi.')
    expect(items[1]).toHaveTextContent('24.11.2026 · Demo Öğretmen')
    expect(items[1]).toHaveTextContent('Derse katılımı iyiydi.')
    expect(api.getEntries).toHaveBeenCalledWith(1)
  })

  test('düzenlenmiş notta "Düzenlendi" etiketi görünür, diğerlerinde görünmez (FR-M5-02)', async () => {
    render(<EntriesPage user={specialist} />)
    await screen.findByRole('list', { name: 'Uzman notları' })

    expect(within(itemFor('Göz teması kurdu.')).getByText('Düzenlendi')).toBeInTheDocument()
    expect(within(itemFor('Grup oyununda sırasını bekledi.')).queryByText('Düzenlendi')).toBeNull()
    expect(screen.getAllByText('Düzenlendi')).toHaveLength(1)
  })

  test('not yoksa boş mesajı gösterir', async () => {
    api.getEntries.mockResolvedValue([])
    render(<EntriesPage user={specialist} />)

    expect(await screen.findByText('Henüz not yok.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  describe('veli (sadece okur)', () => {
    test('notları görür ama ekleme formu ve "Düzenle" butonu yoktur', async () => {
      render(<EntriesPage user={parent} />)

      await screen.findByRole('list', { name: 'Uzman notları' })
      expect(screen.getByText('Derse katılımı iyiydi.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Düzenle' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Notu ekle' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Not')).not.toBeInTheDocument()
      expect(screen.getByText(/sadece çocuğa bağlı uzmanlar ekler ve düzenler/)).toBeInTheDocument()
    })
  })

  describe('uzman – not ekleme (FR-M5-01)', () => {
    test('formu doldurup notu ekler, listeyi yeniler ve formu temizler', async () => {
      api.getEntries.mockResolvedValue([])
      api.createEntry.mockResolvedValue(myEntry)
      render(<EntriesPage user={specialist} />)
      await screen.findByText('Henüz not yok.')

      api.getEntries.mockResolvedValue([myEntry])
      fireEvent.change(screen.getByLabelText('Not'), {
        target: { value: 'Grup oyununda sırasını bekledi.' },
      })
      fireEvent.change(screen.getByLabelText('Tarih'), { target: { value: '2026-11-25' } })
      fireEvent.click(screen.getByRole('button', { name: 'Notu ekle' }))

      expect(await screen.findByText('Grup oyununda sırasını bekledi.')).toBeInTheDocument()
      expect(api.createEntry).toHaveBeenCalledWith(1, {
        text: 'Grup oyununda sırasını bekledi.',
        entryDate: '2026-11-25',
      })
      expect(screen.getByRole('status')).toHaveTextContent('Not eklendi.')
      expect(screen.getByLabelText('Not')).toHaveValue('')
    })

    test('tarih kutusu bugünle dolu gelir', async () => {
      render(<EntriesPage user={specialist} />)
      await screen.findByRole('list', { name: 'Uzman notları' })

      expect(screen.getByLabelText('Tarih').value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    })

    test('backend hatasını gösterir ve formu korur', async () => {
      api.createEntry.mockRejectedValue(new Error('Not metni zorunludur'))
      render(<EntriesPage user={specialist} />)
      await screen.findByRole('list', { name: 'Uzman notları' })

      fireEvent.change(screen.getByLabelText('Not'), { target: { value: 'Deneme' } })
      fireEvent.click(screen.getByRole('button', { name: 'Notu ekle' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Not metni zorunludur')
      expect(screen.getByLabelText('Not')).toHaveValue('Deneme')
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })
  })

  describe('uzman – düzenleme (FR-M5-02)', () => {
    test('sadece kendi notlarında "Düzenle" butonu çıkar', async () => {
      render(<EntriesPage user={specialist} />)
      await screen.findByRole('list', { name: 'Uzman notları' })

      expect(within(itemFor('Grup oyununda sırasını bekledi.')).getByRole('button', { name: 'Düzenle' })).toBeInTheDocument()
      expect(within(itemFor('Göz teması kurdu.')).getByRole('button', { name: 'Düzenle' })).toBeInTheDocument()
      expect(within(itemFor('Derse katılımı iyiydi.')).queryByRole('button', { name: 'Düzenle' })).toBeNull()
    })

    test('başka uzmanın notunu yazan olmayan uzman düzenleyemez', async () => {
      render(<EntriesPage user={otherSpecialist} />)
      await screen.findByRole('list', { name: 'Uzman notları' })

      expect(screen.getAllByRole('button', { name: 'Düzenle' })).toHaveLength(1)
      expect(within(itemFor('Derse katılımı iyiydi.')).getByRole('button', { name: 'Düzenle' })).toBeInTheDocument()
    })

    test('mevcut metin ve tarihle düzenleme formu açılır, kaydedince nota "Düzenlendi" gelir', async () => {
      const updated = { ...myEntry, text: 'Sırasını bekledi ve arkadaşına yardım etti.', edited: true }
      api.updateEntry.mockResolvedValue(updated)
      render(<EntriesPage user={specialist} />)
      await screen.findByRole('list', { name: 'Uzman notları' })

      fireEvent.click(
        within(itemFor('Grup oyununda sırasını bekledi.')).getByRole('button', { name: 'Düzenle' })
      )
      expect(screen.getByLabelText('Notu düzenle')).toHaveValue('Grup oyununda sırasını bekledi.')
      expect(screen.getByLabelText('Tarihi düzenle')).toHaveValue('2026-11-25')

      fireEvent.change(screen.getByLabelText('Notu düzenle'), {
        target: { value: 'Sırasını bekledi ve arkadaşına yardım etti.' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))

      // Önce kaydın bitmesini bekle: düzenleme sırasında textarea da aynı metni taşıdığı için
      // metne göre beklemek formu kapanmadan eşleşir.
      expect(await screen.findByRole('status')).toHaveTextContent('Not güncellendi.')
      expect(api.updateEntry).toHaveBeenCalledWith(1, 10, {
        text: 'Sırasını bekledi ve arkadaşına yardım etti.',
        entryDate: '2026-11-25',
      })
      expect(screen.queryByLabelText('Notu düzenle')).not.toBeInTheDocument()
      expect(screen.getByText('Sırasını bekledi ve arkadaşına yardım etti.')).toBeInTheDocument()
      expect(
        within(itemFor('Sırasını bekledi ve arkadaşına yardım etti.')).getByText('Düzenlendi')
      ).toBeInTheDocument()
    })

    test('Vazgeç formu kapatır ve notu değiştirmez', async () => {
      render(<EntriesPage user={specialist} />)
      await screen.findByRole('list', { name: 'Uzman notları' })

      fireEvent.click(
        within(itemFor('Grup oyununda sırasını bekledi.')).getByRole('button', { name: 'Düzenle' })
      )
      fireEvent.change(screen.getByLabelText('Notu düzenle'), { target: { value: 'Vazgeçilecek' } })
      fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }))

      expect(screen.queryByLabelText('Notu düzenle')).not.toBeInTheDocument()
      expect(screen.getByText('Grup oyununda sırasını bekledi.')).toBeInTheDocument()
      expect(api.updateEntry).not.toHaveBeenCalled()
    })

    test('backend hatasını gösterir ve düzenleme formu açık kalır', async () => {
      api.updateEntry.mockRejectedValue(new Error('Sadece notu yazan uzman düzenleyebilir'))
      render(<EntriesPage user={specialist} />)
      await screen.findByRole('list', { name: 'Uzman notları' })

      fireEvent.click(
        within(itemFor('Grup oyununda sırasını bekledi.')).getByRole('button', { name: 'Düzenle' })
      )
      fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('Sadece notu yazan uzman düzenleyebilir')
      expect(screen.getByLabelText('Notu düzenle')).toBeInTheDocument()
    })
  })

  test('notlar yüklenemezse hata gösterir', async () => {
    api.getEntries.mockRejectedValue(new Error('Bu çocuğa erişim yetkiniz yok'))
    render(<EntriesPage user={specialist} />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Bu çocuğa erişim yetkiniz yok')
  })

  test('bağlı çocuk yoksa mesaj gösterir ve not eklenemez', async () => {
    api.getChildren.mockResolvedValue([])
    render(<EntriesPage user={specialist} />)

    expect(await screen.findByText('Notlarını görebileceğiniz bir çocuk yok.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Notu ekle' })).toBeDisabled()
    expect(api.getEntries).not.toHaveBeenCalled()
  })

  test('birden fazla çocuk varsa seçilen çocuğun notlarını ve eklemesini kullanır', async () => {
    api.getChildren.mockResolvedValue([
      { id: 1, name: 'Demo Çocuk' },
      { id: 5, name: 'İkinci Çocuk' },
    ])
    render(<EntriesPage user={specialist} />)
    await screen.findByText('Derse katılımı iyiydi.')

    api.getEntries.mockResolvedValue([])
    fireEvent.change(screen.getByLabelText('Çocuk'), { target: { value: '5' } })

    expect(await screen.findByText('Henüz not yok.')).toBeInTheDocument()
    expect(api.getEntries).toHaveBeenLastCalledWith(5)

    api.createEntry.mockResolvedValue(myEntry)
    fireEvent.change(screen.getByLabelText('Not'), { target: { value: 'İkinci çocuk için not' } })
    fireEvent.click(screen.getByRole('button', { name: 'Notu ekle' }))

    await waitFor(() => expect(api.createEntry).toHaveBeenCalled())
    expect(api.createEntry).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ text: 'İkinci çocuk için not' })
    )
  })
})
