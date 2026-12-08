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

jest.mock('../src/services/pipeline/defaultPipelineDeps', () => ({
  defaultPipelineDeps: {
    preprocessImage: jest.fn(async (uri: string) => ({ uri, width: 1280, height: 960 })),
    cropThumbnail: jest.fn(async () => 'file:///thumb.jpg'),
  },
}));

import { useAppStore } from '../src/store/useAppStore';

describe('useAppStore', () => {
  it('geçerli URL kaydeder, geçersizi reddeder', () => {
    const bad = useAppStore.getState().setApiBaseUrl('hatali-url');
    expect(bad.ok).toBe(false);

    const ok = useAppStore.getState().setApiBaseUrl('http://192.168.1.25:8000/');
    expect(ok.ok).toBe(true);
    expect(useAppStore.getState().apiBaseUrl).toBe('http://192.168.1.25:8000');
  });

  it('URL boşken startAnalysis hata durumuna düşer', async () => {
    await useAppStore.getState().resetEngineSettings();
    await useAppStore.getState().startAnalysis({
      imageUri: 'file:///tray.jpg',
      imageWidth: 1280,
      imageHeight: 960,
    });
    expect(useAppStore.getState().analysis.status).toBe('error');
    expect(useAppStore.getState().analysis.errorTr).toContain('Ayarlar');
  });
});
