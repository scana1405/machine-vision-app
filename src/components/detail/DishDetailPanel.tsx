import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { motion, radii, spacing } from '../../theme/tokens';
import type { AnalyzedRegion } from '../../types/analysis';
import type { ThresholdConfig } from '../../types/decision';
import { AmbiguousDishPanel } from './AmbiguousDishPanel';
import { ConfidentDishPanel } from './ConfidentDishPanel';
import { DecisionRationale } from './DecisionRationale';
import { StatusChip } from './StatusChip';
import { UnknownDishPanel } from './UnknownDishPanel';

interface DishDetailPanelProps {
  region: AnalyzedRegion;
  thresholds?: ThresholdConfig;
  onRetake: () => void;
}

/** Seçili bölgenin 4 durumlu detay paneli; bölge değişince 200ms fade. */
export function DishDetailPanel({ region, thresholds, onRetake }: DishDetailPanelProps) {
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: motion.fast + 20,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [region.regionId, fade]);

  return (
    <Animated.View style={[styles.card, { opacity: fade }]}>
      <View style={styles.topRow}>
        <View style={styles.indexBadge}>
          <Text style={styles.indexText}>{region.displayIndex}</Text>
        </View>
        <StatusChip state={region.state} />
        <Text style={styles.modelNote}>Model karar durumu</Text>
      </View>

      {/* key: seçim değişince panelin iç durumu (açık akordeon, seçili aday) sıfırlansın. */}
      <View key={region.regionId}>
        {region.state === 'CONFIDENT' ? <ConfidentDishPanel region={region} /> : null}
        {region.state === 'AMBIGUOUS' ? <AmbiguousDishPanel region={region} /> : null}
        {region.state === 'UNKNOWN' || region.state === 'UNKNOWN_WITH_CATEGORY' ? (
          <UnknownDishPanel region={region} onRetake={onRetake} />
        ) : null}
      </View>

      <DecisionRationale region={region} {...(thresholds ? { thresholds } : {})} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    gap: spacing.xl,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: surfaces.border,
    backgroundColor: surfaces.card,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  indexBadge: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 6,
    borderRadius: radii.badge,
    backgroundColor: ink.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexText: { ...typography.monoMetric, color: ink.inverse },
  modelNote: { ...typography.caption, color: ink.muted },
});
