import type {
  HealthCheckResult,
  InferenceEngine,
  InferenceRequest,
  RawTrayInferenceResponse,
} from '../../types/inference';
import { InferenceError } from './errors';

/**
 * Cihaz içi çıkarım için genişletme yuvası.
 *
 * TFLite / ONNX Runtime entegrasyonu: model paketi (.tflite / .onnx) eklendiğinde
 * `analyzeTray` içinde (1) görüntü tensöre çevrilir, (2) model çalıştırılır,
 * (3) çıktı `parseRawTrayInferenceResponse` ile sözleşmeye (bbox [0,1], alerjen alanı yok)
 * dönüştürülüp doğrulanır. `checkHealth` model dosyasının yüklü olduğunu denetlemelidir.
 */
export class OnDeviceInferenceAdapter implements InferenceEngine {
  readonly id = 'on_device' as const;
  readonly displayNameTr = 'On-Device (Yakında)';

  async analyzeTray(_request: InferenceRequest): Promise<RawTrayInferenceResponse> {
    throw new InferenceError(
      'ENGINE_UNAVAILABLE',
      'Cihaz içi model paketi henüz eklenmedi. Lütfen Mock veya REST API modunu kullanın.',
    );
  }

  async checkHealth(): Promise<HealthCheckResult> {
    return { ok: false, detailTr: 'Model paketi bekleniyor. Cihaz içi motor henüz etkin değil.' };
  }
}
