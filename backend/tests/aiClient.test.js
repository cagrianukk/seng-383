const {
  AiError,
  NO_DECISION_RULE,
  SYSTEM_PROMPTS,
  resolveMode,
  buildPrompt,
  mockSummary,
  createAiClient,
  generateSummary,
} = require('../src/services/aiClient');

const RECORDS = [
  { type: 'event', date: '2030-01-07T10:00', title: 'Psikolog seansı' },
  { type: 'task', date: '2030-01-08', title: '10 dakika kitap oku', area: 'language', status: 'done' },
  { type: 'task', date: '2030-01-10', title: 'Lego ile kule yap', area: 'motor', status: 'open' },
  { type: 'entry', date: '2030-01-09', title: 'Uzman notu', text: 'Göz teması kurdu.' },
];
const WEEK = '2030-01-07';

// Gerçek ağa asla çıkılmadığını doğrulamak için: çağrılırsa test düşer.
const noNetwork = () => {
  throw new Error('ağ isteği yapılmamalıydı');
};

describe('resolveMode (FR-M8-07)', () => {
  test('AI_MODE verilmezse mock', () => {
    expect(resolveMode({})).toBe('mock');
  });

  test('AI_MODE=mock → mock', () => {
    expect(resolveMode({ AI_MODE: 'mock' })).toBe('mock');
  });

  test('AI_MODE=real → real', () => {
    expect(resolveMode({ AI_MODE: 'real' })).toBe('real');
  });

  test('bilinmeyen değer mock sayılır', () => {
    expect(resolveMode({ AI_MODE: 'gercek' })).toBe('mock');
  });

  test('NODE_ENV=test iken AI_MODE=real olsa bile mock (testler ve CI gerçek AI çağırmaz)', () => {
    expect(resolveMode({ NODE_ENV: 'test', AI_MODE: 'real' })).toBe('mock');
  });

  test('jest altında varsayılan istemci mock modunda', () => {
    expect(createAiClient().mode).toBe('mock');
  });
});

describe('prompt şablonları (FR-M8-02, FR-M8-06)', () => {
  test('veli ve uzman için ayrı prompt var', () => {
    expect(SYSTEM_PROMPTS.parent).toBeTruthy();
    expect(SYSTEM_PROMPTS.specialist).toBeTruthy();
    expect(SYSTEM_PROMPTS.parent).not.toBe(SYSTEM_PROMPTS.specialist);
  });

  test.each(['parent', 'specialist'])('%s prompt\'u karar verme, teşhis ve tedavi yasağını içerir', (role) => {
    expect(NO_DECISION_RULE).toBe('Karar verme, teşhis veya tedavi önerme.');
    expect(SYSTEM_PROMPTS[role]).toContain(NO_DECISION_RULE);
  });

  test.each(['parent', 'specialist'])('%s prompt\'u kayıtlardaki talimatları yok saymasını söyler', (role) => {
    expect(SYSTEM_PROMPTS[role]).toContain('talimat');
  });

  test('buildPrompt rolün prompt\'unu ve kayıtları kullanır', () => {
    const parent = buildPrompt('parent', WEEK, RECORDS);
    const specialist = buildPrompt('specialist', WEEK, RECORDS);
    expect(parent.system).toBe(SYSTEM_PROMPTS.parent);
    expect(specialist.system).toBe(SYSTEM_PROMPTS.specialist);
    for (const { user } of [parent, specialist]) {
      expect(user).not.toContain(WEEK);
      expect(user).toContain('07.01.2030');
      expect(user).toContain('07.01.2030 10:00');
      expect(user).toContain('Psikolog seansı');
      expect(user).toContain('10 dakika kitap oku');
      expect(user).toContain('Göz teması kurdu.');
      expect(user).toContain('<kayitlar>');
    }
  });

  test('buildPrompt kayıt yoksa da çalışır', () => {
    const { user } = buildPrompt('parent', WEEK, []);
    expect(user).toContain('<kayitlar>');
  });

  test('geçersiz rol hata verir', () => {
    expect(() => buildPrompt('child', WEEK, RECORDS)).toThrow('Geçersiz özet rolü');
  });
});

describe('mock modu', () => {
  test('aynı girdiye aynı metni verir ve ağ kullanmaz', async () => {
    const client = createAiClient({ env: { AI_MODE: 'mock' }, fetchImpl: noNetwork });
    const a = await client.generateSummary({ role: 'parent', weekStart: WEEK, records: RECORDS });
    const b = await client.generateSummary({ role: 'parent', weekStart: WEEK, records: RECORDS });
    expect(a).toBe(b);
  });

  test('kayıt sayılarını yansıtır', () => {
    const text = mockSummary('parent', WEEK, RECORDS);
    expect(text).toContain('07.01.2030 haftasında');
    expect(text).not.toContain(WEEK);
    expect(text).toContain('1 etkinlik');
    expect(text).toContain('2 görev (1 tamamlandı)');
    expect(text).toContain('1 uzman notu');
  });

  test('veli ve uzman metni farklıdır', () => {
    expect(mockSummary('parent', WEEK, RECORDS)).not.toBe(mockSummary('specialist', WEEK, RECORDS));
  });

  test('kayıtların içeriğini (not metni) metne taşımaz', () => {
    expect(mockSummary('parent', WEEK, RECORDS)).not.toContain('Göz teması');
  });

  test('geçersiz rol hata verir', async () => {
    await expect(generateSummary({ role: 'child', weekStart: WEEK, records: [] })).rejects.toThrow(
      'Geçersiz özet rolü'
    );
  });

  test('varsayılan generateSummary jest altında mock cevap verir', async () => {
    const text = await generateSummary({ role: 'specialist', weekStart: WEEK, records: RECORDS });
    expect(text).toBe(mockSummary('specialist', WEEK, RECORDS));
  });
});

describe('real modu (fetch taklit edilir)', () => {
  const realEnv = { AI_MODE: 'real', ANTHROPIC_API_KEY: 'test-key', AI_MODEL: 'test-model' };

  function okResponse(body) {
    return { ok: true, json: async () => body };
  }

  test('prompt ve kayıtları gönderir, metni döner', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      okResponse({ content: [{ type: 'text', text: '  Hafta sakin geçti.  ' }] })
    );
    const client = createAiClient({ env: realEnv, fetchImpl });
    expect(client.mode).toBe('real');

    const text = await client.generateSummary({ role: 'parent', weekStart: WEEK, records: RECORDS });
    expect(text).toBe('Hafta sakin geçti.');

    const datedFetch = jest.fn().mockResolvedValue(
      okResponse({ content: [{ type: 'text', text: '2030-01-07 haftası tamamlandı.' }] })
    );
    const datedClient = createAiClient({ env: realEnv, fetchImpl: datedFetch });
    await expect(
      datedClient.generateSummary({ role: 'parent', weekStart: WEEK, records: RECORDS })
    ).resolves.toBe('07.01.2030 haftası tamamlandı.');

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(init.headers['x-api-key']).toBe('test-key');
    const body = JSON.parse(init.body);
    expect(body.model).toBe('test-model');
    expect(body.system).toBe(SYSTEM_PROMPTS.parent);
    expect(body.system).toContain(NO_DECISION_RULE);
    expect(body.messages[0].content).toContain('Psikolog seansı');
  });

  test('uzman için uzman prompt\'u gönderilir', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(okResponse({ content: [{ type: 'text', text: 'Özet' }] }));
    const client = createAiClient({ env: realEnv, fetchImpl });
    await client.generateSummary({ role: 'specialist', weekStart: WEEK, records: RECORDS });
    expect(JSON.parse(fetchImpl.mock.calls[0][1].body).system).toBe(SYSTEM_PROMPTS.specialist);
  });

  test('API anahtarı yoksa 503', async () => {
    const client = createAiClient({ env: { AI_MODE: 'real' }, fetchImpl: noNetwork });
    await expect(
      client.generateSummary({ role: 'parent', weekStart: WEEK, records: RECORDS })
    ).rejects.toMatchObject({ status: 503 });
  });

  test('ağ hatasında 502', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('bağlantı koptu'));
    const client = createAiClient({ env: realEnv, fetchImpl });
    const promise = client.generateSummary({ role: 'parent', weekStart: WEEK, records: RECORDS });
    await expect(promise).rejects.toBeInstanceOf(AiError);
    await expect(promise).rejects.toMatchObject({ status: 502 });
  });

  test('AI hata kodu dönerse 502', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    const client = createAiClient({ env: realEnv, fetchImpl });
    await expect(
      client.generateSummary({ role: 'parent', weekStart: WEEK, records: RECORDS })
    ).rejects.toMatchObject({ status: 502 });
  });

  test('boş cevapta 502', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(okResponse({ content: [] }));
    const client = createAiClient({ env: realEnv, fetchImpl });
    await expect(
      client.generateSummary({ role: 'parent', weekStart: WEEK, records: RECORDS })
    ).rejects.toMatchObject({ status: 502 });
  });
});
