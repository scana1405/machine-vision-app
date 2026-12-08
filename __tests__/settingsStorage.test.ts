const mockStorage: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k: string) => (k in mockStorage ? mockStorage[k] : null)),
    setItem: jest.fn(async (k: string, v: string) => {
      mockStorage[k] = v;
    }),
    removeItem: jest.fn(async (k: string) => {
      delete mockStorage[k];
    }),
  },
}));

import {
  clearHistory,
  loadHistory,
  loadSettings,
  resetEngineSettingsStorage,
  saveSettings,
  validateApiBaseUrl,
} from '../src/services/storage/settingsStorage';

beforeEach(() => {
  for (const k of Object.keys(mockStorage)) delete mockStorage[k];
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
});

describe('settingsStorage (dinamik sunucu URL)', () => {
  it('geçersiz URL reddedilir, geçerli URL kırpılıp kaydedilir', async () => {
    expect(validateApiBaseUrl('').ok).toBe(false);
    expect(validateApiBaseUrl('192.168.1.20:8000').ok).toBe(false);
    expect(validateApiBaseUrl('http://192.168.1.20:8000/')).toEqual({
      ok: true,
      url: 'http://192.168.1.20:8000',
    });

    await saveSettings({ apiBaseUrl: 'http://10.0.0.5:8000/' });
    const loaded = await loadSettings();
    expect(loaded.apiBaseUrl).toBe('http://10.0.0.5:8000');
  });

  it('resetEngineSettingsStorage kaydı siler ve .env varsayılanına döner', async () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.example.com';
    await saveSettings({ apiBaseUrl: 'http://192.168.1.20:8000' });
    expect((await loadSettings()).apiBaseUrl).toBe('http://192.168.1.20:8000');

    await resetEngineSettingsStorage();
    expect((await loadSettings()).apiBaseUrl).toBe('https://api.example.com');
  });

  it('geçmiş boş başlar ve temizlenebilir', async () => {
    expect(await loadHistory()).toEqual([]);
    await clearHistory();
    expect(await loadHistory()).toEqual([]);
  });
});
