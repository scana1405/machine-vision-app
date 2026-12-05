import { cropRegionThumbnail, preprocessTrayImage } from '../inference/imagePreprocessor';
import type { PipelineDeps } from './TrayAnalysisPipeline';

/** Gerçek expo-image-manipulator tabanlı bağımlılıklar. */
export const defaultPipelineDeps: PipelineDeps = {
  preprocessImage: (uri) => preprocessTrayImage(uri),
  cropThumbnail: (uri, width, height, bbox) => cropRegionThumbnail(uri, width, height, bbox),
};
