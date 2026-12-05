import { Image, StyleSheet, View } from 'react-native';
import { surfaces } from '../../theme/colors';
import { radii } from '../../theme/tokens';
import { DEMO_TRAY_IMAGE_URI } from '../../services/pipeline/TrayAnalysisPipeline';
import type { AnalyzedRegion } from '../../types/analysis';
import { DemoTrayArtwork } from './DemoTrayArtwork';

interface RegionThumbnailProps {
  region: AnalyzedRegion;
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  width: number;
  height: number;
}

/** Bölge bbox'ına göre kırpılmış önizleme: thumbnailUri, demo çizimi ya da gerçek fotoğraftan "cover" kırpma. */
export function RegionThumbnail({ region, imageUri, imageWidth, imageHeight, width, height }: RegionThumbnailProps) {
  const { bbox } = region;
  let content;
  if (region.thumbnailUri) {
    content = <Image source={{ uri: region.thumbnailUri }} style={{ width, height }} resizeMode="cover" />;
  } else if (imageUri === DEMO_TRAY_IMAGE_URI) {
    content = <DemoTrayArtwork width={width} height={height} crop={bbox} />;
  } else {
    const regionPxW = bbox.width * imageWidth;
    const regionPxH = bbox.height * imageHeight;
    const scale = Math.max(width / regionPxW, height / regionPxH);
    const drawW = imageWidth * scale;
    const drawH = imageHeight * scale;
    const cx = (bbox.x + bbox.width / 2) * drawW;
    const cy = (bbox.y + bbox.height / 2) * drawH;
    content = (
      <Image
        source={{ uri: imageUri }}
        style={{ position: 'absolute', width: drawW, height: drawH, left: width / 2 - cx, top: height / 2 - cy }}
        resizeMode="stretch"
      />
    );
  }
  return (
    <View style={[styles.frame, { width, height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', borderRadius: radii.thumbnail, backgroundColor: surfaces.cardSubtle },
});
