import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import DocumentsPage from './DocumentsPage'
import * as api from '../api'

vi.mock('../api')

const report = {
  id: 1,
  fileName: 'Gelişim raporu.pdf',
  fileType: 'application/pdf',
  size: 250 * 1024,
  uploadedBy: 2,
  uploaderName: 'Demo Uzman',
  uploadedAt: '2026-11-27T09:00:00.000Z',
}
const drawing = {
  id: 2,
  fileName: 'cizim.png',
  fileType: 'image/png',
  size: 2.5 * 1024 * 1024,
  uploadedBy: 1,
  uploaderName: 'Demo Veli',
  uploadedAt: '2026-11-25T09:00:00.000Z',
}

function makeFile(name, type, size = 1000) {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

function chooseFile(file) {
  fireEvent.change(screen.getByLabelText(/^Dosya/), { target: { files: [file] } })
}

describe('DocumentsPage', () => {
  beforeEach(() => {
    api.getChildren.mockResolvedValue([{ id: 1, name: 'Demo Çocuk' }])
    api.getDocuments.mockResolvedValue([report, drawing])
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.resetAllMocks()
  })

  test('dokümanları ad, tür, boyut, yükleyen ve tarihle listeler (FR-M6-03)', async () => {
    render(<DocumentsPage />)

    const list = await screen.findByRole('list', { name: 'Yüklenen dokümanlar' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)

    expect(items[0]).toHaveTextContent('Gelişim raporu.pdf')
    expect(items[0]).toHaveTextContent('PDF · 250 KB · Demo Uzman · 27.11.2026')
    expect(items[1]).toHaveTextContent('cizim.png')
    expect(items[1]).toHaveTextContent('PNG · 2.5 MB · Demo Veli · 25.11.2026')
    expect(api.getDocuments).toHaveBeenCalledWith(1)
  })

  test('çocuk kaydı yoksa yükleme formu ve liste başlığı gösterilmez', async () => {
    api.getChildren.mockResolvedValue([])
    render(<DocumentsPage />)

    expect(await screen.findByText('Henüz bir çocuk kaydı yok.')).toBeInTheDocument()
    expect(screen.queryByText('Doküman yükle')).not.toBeInTheDocument()
    expect(screen.queryByText('Yüklenen dokümanlar')).not.toBeInTheDocument()
    expect(api.getDocuments).not.toHaveBeenCalled()
  })

  test('doküman yoksa boş mesajı gösterir', async () => {
    api.getDocuments.mockResolvedValue([])
    render(<DocumentsPage />)

    expect(await screen.findByText('Henüz doküman yok.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  test('dosya seçilmeden Yükle butonu pasiftir', async () => {
    render(<DocumentsPage />)
    await screen.findByRole('list', { name: 'Yüklenen dokümanlar' })

    expect(screen.getByRole('button', { name: 'Yükle' })).toBeDisabled()
  })

  test('dosya yüklenince listenin en üstüne eklenir (FR-M6-01)', async () => {
    const file = makeFile('yeni rapor.pdf', 'application/pdf')
    const uploaded = { ...report, id: 3, fileName: 'yeni rapor.pdf', uploadedAt: '2026-11-29T09:00:00.000Z' }
    api.uploadDocument.mockResolvedValue(uploaded)
    render(<DocumentsPage />)
    await screen.findByRole('list', { name: 'Yüklenen dokümanlar' })

    chooseFile(file)
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }))

    expect(await screen.findByText('Doküman yüklendi.')).toBeInTheDocument()
    expect(api.uploadDocument).toHaveBeenCalledWith(1, file)
    const items = within(screen.getByRole('list', { name: 'Yüklenen dokümanlar' })).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('yeni rapor.pdf')
    expect(screen.getByRole('button', { name: 'Yükle' })).toBeDisabled()
  })

  test('PDF/PNG/JPEG dışındaki dosyada hata gösterir, istek atmaz (FR-M6-02)', async () => {
    render(<DocumentsPage />)
    await screen.findByRole('list', { name: 'Yüklenen dokümanlar' })

    chooseFile(makeFile('not.txt', 'text/plain'))
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Sadece PDF, PNG veya JPEG dosyası yüklenebilir')
    expect(api.uploadDocument).not.toHaveBeenCalled()
  })

  test('5 MB üstü dosyada hata gösterir, istek atmaz (FR-M6-06)', async () => {
    render(<DocumentsPage />)
    await screen.findByRole('list', { name: 'Yüklenen dokümanlar' })

    chooseFile(makeFile('buyuk.pdf', 'application/pdf', 5 * 1024 * 1024 + 1))
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Dosya en fazla 5 MB olabilir')
    expect(api.uploadDocument).not.toHaveBeenCalled()
  })

  test('backend hata verirse mesajını gösterir', async () => {
    api.uploadDocument.mockRejectedValue(new Error('Sadece PDF, PNG veya JPEG dosyası yüklenebilir'))
    render(<DocumentsPage />)
    await screen.findByRole('list', { name: 'Yüklenen dokümanlar' })

    chooseFile(makeFile('sahte.pdf', 'application/pdf'))
    fireEvent.click(screen.getByRole('button', { name: 'Yükle' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Sadece PDF, PNG veya JPEG dosyası yüklenebilir')
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
  })

  test('İndir butonu dosyayı gerçek adıyla kaydettirir (FR-M6-04)', async () => {
    const blob = new Blob(['%PDF'], { type: 'application/pdf' })
    api.downloadDocument.mockResolvedValue(blob)
    URL.createObjectURL = vi.fn(() => 'blob:test')
    URL.revokeObjectURL = vi.fn()
    const saved = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      saved.push({ href: this.href, download: this.download })
    })
    render(<DocumentsPage />)
    const list = await screen.findByRole('list', { name: 'Yüklenen dokümanlar' })

    fireEvent.click(within(list).getAllByRole('button', { name: 'İndir' })[0])

    await vi.waitFor(() => expect(saved).toHaveLength(1))
    expect(api.downloadDocument).toHaveBeenCalledWith(1, 1)
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
    expect(saved[0]).toEqual({ href: 'blob:test', download: 'Gelişim raporu.pdf' })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test')
  })

  test('indirme başarısız olursa hata gösterir', async () => {
    api.downloadDocument.mockRejectedValue(new Error('Doküman indirilemedi'))
    render(<DocumentsPage />)
    const list = await screen.findByRole('list', { name: 'Yüklenen dokümanlar' })

    fireEvent.click(within(list).getAllByRole('button', { name: 'İndir' })[0])

    expect(await screen.findByRole('alert')).toHaveTextContent('Doküman indirilemedi')
  })
})
