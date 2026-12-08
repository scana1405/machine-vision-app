import { StyleSheet, Text, View } from 'react-native';
import { Info } from 'lucide-react-native';
import { ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { iconStrokeWidth, radii, spacing } from '../../theme/tokens';
import type { AnalyzedRegion } from '../../types/analysis';
import type { ThresholdConfig } from '../../types/decision';

interface DecisionRationaleProps {
  region: AnalyzedRegion;
  thresholds?: ThresholdConfig;
}

function f(v: number): string {
  return v.toFixed(2);
}

/** Karar gerekçesi + ilgili eşik değerleri (sunucudan gelen verilerle). */
export function DecisionRationale({ region, thresholds: t }: DecisionRationaleProps) {
  const metrics: string[] = [`pc1=${f(region.upperCategoryConfidence)}`];
  if (t) metrics.push(`τ_cat=${f(t.categoryMin)}`);
  const [c1, c2] = region.candidates;
  if (c1) metrics.push(`p1=${f(c1.confidence)}`);
  if (c2) metrics.push(`p2=${f(c2.confidence)}`);
  if (t && region.state === 'CONFIDENT') metrics.push(`τ_dish=${f(t.dishConfidentMin)}`);
  if (t && region.state === 'AMBIGUOUS') {
    metrics.push(`δ_ambig=${f(t.ambiguityMaxMargin)}`, `p1≥${f(t.ambiguityMinTop1)}`, `p2≥${f(t.ambiguityMinTop2)}`);
  }
  if (t && region.state === 'UNKNOWN_WITH_CATEGORY') metrics.push(`τ_dish=${f(t.dishConfidentMin)}`);
  metrics.push(`tespit=${f(region.detectionConfidence)}`);

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Info size={14} color={ink.secondary} strokeWidth={iconStrokeWidth} />
        <Text style={styles.headText}>Karar gerekçesi</Text>
      </View>
      <Text style={styles.reason}>{region.reasonTr}</Text>
      <View style={styles.metrics}>
        {metrics.map((m) => (
          <Text key={m} style={styles.metric}>
            {m}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: spacing.md, gap: spacing.sm, borderRadius: radii.card, backgroundColor: surfaces.cardSubtle },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headText: { ...typography.caption, color: ink.secondary },
  reason: { ...typography.bodyMedium, color: ink.secondary },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metric: { ...typography.monoMetric, fontSize: 12, lineHeight: 16, color: ink.primary },
});
