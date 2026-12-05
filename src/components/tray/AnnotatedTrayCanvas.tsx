import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';
import { Eye, EyeOff } from 'lucide-react-native';
import { categoryColors, decisionColors, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { motion, radii, spacing, touchTarget } from '../../theme/tokens';
import { DEMO_TRAY_IMAGE_URI } from '../../services/pipeline/TrayAnalysisPipeline';
import type { AnalyzedRegion } from '../../types/analysis';
import { IconButton } from '../common/IconButton';
import { DemoTrayArtwork } from './DemoTrayArtwork';
import { getCanvasLabel, getRegionA11yLabel } from './regionPresentation';

interface AnnotatedTrayCanvasProps {
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  regions: AnalyzedRegion[];
  selectedRegionId: string;
  onSelect: (regionId: string) => void;
}

const LABEL_HEIGHT = 22;

interface BoxStyle {
  stroke: string;
  dash: number[] | undefined;
  labelBg: string;
  labelText: string;
}

function boxStyleFor(region: AnalyzedRegion): BoxStyle {
  if (region.state === 'CONFIDENT' && region.upperCategory) {
    const c = categoryColors[region.upperCategory];
    return { stroke: c.stroke, dash: undefined, labelBg: c.bg, labelText: c.text };
  }
  if (region.state === 'AMBIGUOUS') {
    const d = decisionColors.AMBIGUOUS;
    return { stroke: d.border, dash: [6, 4], labelBg: d.bg, labelText: d.text };
  }
  if (region.state === 'CONFIDENT') {
    const d = decisionColors.CONFIDENT;
    return { stroke: d.border, dash: undefined, labelBg: d.bg, labelText: d.text };
  }
  const d = decisionColors.UNKNOWN;
  return { stroke: d.border, dash: [2, 4], labelBg: d.bg, labelText: d.text };
}

interface RegionOverlayProps {
  region: AnalyzedRegion;
  selected: boolean;
  canvasW: number;
  canvasH: number;
}

function RegionOverlay({ region, selected, canvasW, canvasH }: RegionOverlayProps) {
  const opacity = useRef(new Animated.Value(selected ? 1 : 0.45)).current;
  useEffect(() => {
    Animated.timing(opacity, {
      toValue: selected ? 1 : 0.45,
      duration: motion.fast,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [selected, opacity]);

  const st = boxStyleFor(region);
  const sw = selected ? 3 : 2;
  // Seçili kutuda (3px) desen karakteri korunacak şekilde kesik/boşluk uzunlukları ölçeklenir.
  const dashScale = selected ? 1.5 : 1;
  const x = region.bbox.x * canvasW;
  const y = region.bbox.y * canvasH;
  const w = region.bbox.width * canvasW;
  const h = region.bbox.height * canvasH;
  const label = getCanvasLabel(region);
  // Etiket kutunun üstüne oturur; yer yoksa kutunun içine alınır.
  const labelTop = y - LABEL_HEIGHT >= 0 ? y - LABEL_HEIGHT : y + sw;
  const labelMax = Math.max(60, canvasW - x);

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg width={canvasW} height={canvasH} style={StyleSheet.absoluteFill}>
        <Rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={4}
          fill="none"
          stroke={st.stroke}
          strokeWidth={sw}
          strokeLinecap="butt"
          {...(st.dash ? { strokeDasharray: st.dash.map((d) => String(d * dashScale)).join(' ') } : {})}
        />
      </Svg>
      <View
        style={[
          styles.label,
          { left: x, top: labelTop, maxWidth: labelMax, backgroundColor: st.labelBg, borderColor: st.stroke },
        ]}
      >
        <Text style={[styles.labelText, { color: st.labelText }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Animated.View>
  );
}

function LegendItem({ dash, label }: { dash: string | undefined; label: string }) {
  return (
    <View style={styles.legendItem}>
      <Svg width={22} height={6}>
        <Line
          x1={1}
          y1={3}
          x2={21}
          y2={3}
          stroke={ink.secondary}
          strokeWidth={2}
          strokeLinecap="butt"
          {...(dash ? { strokeDasharray: dash } : {})}
        />
      </Svg>
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

/** Tepsi görseli + tıklanabilir bölge kutuları (düz / kesikli / noktalı çizgi stilleri). */
export function AnnotatedTrayCanvas({
  imageUri,
  imageWidth,
  imageHeight,
  regions,
  selectedRegionId,
  onSelect,
}: AnnotatedTrayCanvasProps) {
  const [canvasW, setCanvasW] = useState(0);
  const [showBoxes, setShowBoxes] = useState(true);
  const canvasH = canvasW > 0 ? (canvasW * imageHeight) / imageWidth : 0;
  const isDemo = imageUri === DEMO_TRAY_IMAGE_URI;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== canvasW) setCanvasW(w);
  };

  // Büyük kutular altta, küçükler üstte (dokunma önceliği).
  const hitOrder = useMemo(
    () => [...regions].sort((a, b) => b.bbox.width * b.bbox.height - a.bbox.width * a.bbox.height),
    [regions],
  );

  return (
    <View style={styles.wrapper}>
      <View
        style={[styles.frame, { aspectRatio: imageWidth / imageHeight }]}
        onLayout={onLayout}
        accessibilityLabel="Tepsi görseli ve bölge kutuları"
      >
        {isDemo ? (
          canvasW > 0 ? <DemoTrayArtwork width={canvasW} /> : null
        ) : (
          <Image source={{ uri: imageUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        )}

        {showBoxes && canvasW > 0
          ? hitOrder.map((r) => (
              <RegionOverlay
                key={r.regionId}
                region={r}
                selected={r.regionId === selectedRegionId}
                canvasW={canvasW}
                canvasH={canvasH}
              />
            ))
          : null}

        {showBoxes && canvasW > 0
          ? hitOrder.map((r) => {
              const bw = r.bbox.width * canvasW;
              const bh = r.bbox.height * canvasH;
              const hw = Math.max(bw, touchTarget);
              const hh = Math.max(bh, touchTarget);
              const cx = (r.bbox.x + r.bbox.width / 2) * canvasW;
              const cy = (r.bbox.y + r.bbox.height / 2) * canvasH;
              return (
                <Pressable
                  key={`hit-${r.regionId}`}
                  onPress={() => onSelect(r.regionId)}
                  accessibilityRole="button"
                  accessibilityLabel={getRegionA11yLabel(r)}
                  accessibilityState={{ selected: r.regionId === selectedRegionId }}
                  style={{ position: 'absolute', left: cx - hw / 2, top: cy - hh / 2, width: hw, height: hh }}
                />
              );
            })
          : null}

      </View>
      <View style={styles.toolbar}>
        <View style={styles.legend} accessible accessibilityLabel="Çizgi stilleri: düz kesin, kesikli kararsız, noktalı tanınamadı">
          <LegendItem dash={undefined} label="Kesin" />
          <LegendItem dash="6 4" label="Kararsız" />
          <LegendItem dash="2 4" label="Tanınamadı" />
        </View>
        <IconButton
          icon={showBoxes ? EyeOff : Eye}
          onPress={() => setShowBoxes((v) => !v)}
          accessibilityLabel={showBoxes ? 'Kutuları gizle' : 'Kutuları göster'}
        />
      </View>
      {isDemo ? <Text style={styles.caption}>Demo tepsi çizimi — gerçek fotoğraf değildir</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: '100%', gap: spacing.sm },
  frame: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: radii.trayPhoto,
    backgroundColor: surfaces.cardSubtle,
    borderWidth: 1,
    borderColor: surfaces.border,
  },
  label: {
    position: 'absolute',
    height: LABEL_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderWidth: 1,
    borderRadius: 4,
  },
  labelText: { ...typography.monoMetric, fontSize: 11, lineHeight: 14 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, flex: 1 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { ...typography.caption, color: ink.secondary },
  caption: { ...typography.caption, color: ink.muted },
});
