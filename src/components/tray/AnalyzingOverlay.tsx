import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { Check } from 'lucide-react-native';
import { brand, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { iconStrokeWidth, radii, screenPaddingX, spacing } from '../../theme/tokens';
import { ANALYSIS_STEPS, DEMO_TRAY_IMAGE_URI } from '../../services/pipeline/TrayAnalysisPipeline';
import type { AnalysisProgress } from '../../types/analysis';
import { EditorialButton } from '../common/EditorialButton';
import { DemoTrayArtwork } from './DemoTrayArtwork';

interface AnalyzingOverlayProps {
  sourceImageUri?: string;
  progress?: AnalysisProgress;
  onCancel: () => void;
}

const USER_STEPS = ANALYSIS_STEPS.map((s, index) => ({ ...s, index })).filter(
  (s) => s.step === 'segment' || s.step === 'classify' || s.step === 'resolve',
);

/** Analiz aşaması: fotoğraf ekranda kalır, tek ince tarama çizgisi + 3 adımlı ilerleme listesi. */
export function AnalyzingOverlay({ sourceImageUri, progress, onCancel }: AnalyzingOverlayProps) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [reduceMotion, setReduceMotion] = useState(false);
  const scan = useRef(new Animated.Value(0)).current;
  const isDemo = sourceImageUri === DEMO_TRAY_IMAGE_URI;

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
  }, []);

  useEffect(() => {
    if (reduceMotion || box.h === 0) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scan, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.timing(scan, { toValue: 0, duration: 2600, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, box.h, scan]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox({ w: Math.round(width), h: Math.round(height) });
  };

  const translateY = useMemo(
    () => scan.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, box.h - 2)] }),
    [scan, box.h],
  );

  const current = progress?.index ?? 0;
  const firstUserIndex = USER_STEPS[0]?.index ?? 1;

  return (
    <View style={styles.root}>
      <View style={styles.imageFrame} onLayout={onLayout}>
        {isDemo ? (
          box.w > 0 ? <DemoTrayArtwork width={box.w} height={box.h} /> : null
        ) : sourceImageUri ? (
          <Image source={{ uri: sourceImageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : null}
        {!reduceMotion ? (
          <Animated.View pointerEvents="none" style={[styles.scanLine, { transform: [{ translateY }] }]} />
        ) : null}
      </View>

      <View style={styles.steps} accessibilityLiveRegion="polite">
        <Text style={styles.heading} accessibilityRole="header">
          Tepsi analiz ediliyor
        </Text>
        {USER_STEPS.map((s, i) => {
          const done = current > s.index;
          const active = !done && (current === s.index || (s.index === firstUserIndex && current < s.index));
          return (
            <View
              key={s.step}
              style={styles.stepRow}
              accessible
              accessibilityLabel={`Adım ${i + 1} / ${USER_STEPS.length}: ${s.labelTr} ${done ? 'tamamlandı' : active ? 'sürüyor' : 'bekliyor'}`}
            >
              <View style={styles.stepIcon}>
                {done ? (
                  <Check size={18} color={brand.primary} strokeWidth={iconStrokeWidth} />
                ) : active ? (
                  <ActivityIndicator size="small" color={brand.primary} />
                ) : (
                  <View style={styles.pendingDot} />
                )}
              </View>
              <Text style={[styles.stepText, { color: done || active ? ink.primary : ink.muted }]}>{s.labelTr}</Text>
            </View>
          );
        })}
        <View style={styles.cancel}>
          <EditorialButton label="İptal" variant="secondary" onPress={onCancel} fullWidth />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: screenPaddingX, paddingTop: spacing.lg, paddingBottom: spacing.lg, gap: spacing.xl },
  imageFrame: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: radii.trayPhoto,
    backgroundColor: surfaces.cardSubtle,
    borderWidth: 1,
    borderColor: surfaces.border,
  },
  scanLine: { position: 'absolute', left: 0, right: 0, top: 0, height: 2, backgroundColor: brand.primary },
  steps: { gap: spacing.md },
  heading: { ...typography.dishTitle, color: ink.primary, marginBottom: spacing.xs },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 28 },
  stepIcon: { width: 22, alignItems: 'center', justifyContent: 'center' },
  pendingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ink.muted },
  stepText: { ...typography.body, flex: 1, flexShrink: 1 },
  cancel: { marginTop: spacing.sm },
});
