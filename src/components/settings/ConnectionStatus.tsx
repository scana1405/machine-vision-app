import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, CheckCircle2 } from 'lucide-react-native';
import type { HealthCheckState } from '../../store/useAppStore';
import { allergenSeverityColors, brand, decisionColors, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { hairline, iconStrokeWidth, radii, spacing } from '../../theme/tokens';

export interface ConnectionStatusProps {
  health: HealthCheckState;
}

/** Bağlantı durumu göstergesi (bu bir BAĞLANTI durumudur; alerjen güvencesi değildir). */
export function ConnectionStatus({ health }: ConnectionStatusProps) {
  if (health.status === 'idle') {
    return <Text style={styles.idle}>Bağlantı henüz test edilmedi.</Text>;
  }
  if (health.status === 'checking') {
    return (
      <View style={[styles.box, styles.neutral]} accessibilityLiveRegion="polite">
        <ActivityIndicator size="small" color={brand.primary} />
        <Text style={[styles.text, { color: ink.secondary }]}>Bağlantı denetleniyor...</Text>
      </View>
    );
  }
  if (health.status === 'ok') {
    const c = decisionColors.CONFIDENT;
    return (
      <View style={[styles.box, { backgroundColor: c.bg, borderColor: c.border }]} accessibilityLiveRegion="polite">
        <CheckCircle2 size={18} color={c.text} strokeWidth={iconStrokeWidth} />
        <View style={styles.texts}>
          <Text style={[styles.text, { color: c.text }]}>
            Bağlı{health.modelInfo ? ` · ${health.modelInfo}` : ''}
          </Text>
          {health.detailTr ? <Text style={[styles.detail, { color: c.text }]}>{health.detailTr}</Text> : null}
          {health.testedUrl ? <Text style={[styles.url, { color: c.text }]}>{health.testedUrl}</Text> : null}
        </View>
      </View>
    );
  }
  const f = allergenSeverityColors.standard;
  return (
    <View style={[styles.box, { backgroundColor: f.bg, borderColor: f.border }]} accessibilityLiveRegion="polite">
      <AlertCircle size={18} color={f.icon} strokeWidth={iconStrokeWidth} />
      <View style={styles.texts}>
        <Text style={[styles.text, { color: f.text }]}>{health.detailTr ?? 'Bağlantı kurulamadı.'}</Text>
        {health.testedUrl ? <Text style={[styles.url, { color: f.text }]}>{health.testedUrl}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  idle: { ...typography.caption, color: ink.muted },
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.button,
    borderWidth: hairline,
  },
  neutral: { backgroundColor: surfaces.cardSubtle, borderColor: surfaces.border, alignItems: 'center' },
  text: { ...typography.bodyMedium, flexShrink: 1 },
  texts: { flex: 1, flexShrink: 1, gap: 2 },
  detail: { ...typography.caption },
  url: { ...typography.monoMetric, fontSize: typography.caption.fontSize, lineHeight: typography.caption.lineHeight },
});
