import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AlertTriangle, Info } from 'lucide-react-native';
import { brand, decisionColors, ink, surfaces } from '../../theme/colors';
import { fontFamilies, typography } from '../../theme/typography';
import { iconStrokeWidth, radii, spacing, touchTarget } from '../../theme/tokens';
import { ambiguousHeaderTr, ambiguousStaffConsultationTr } from '../../theme/brand';
import { getDishById } from '../../data';
import type { AnalyzedRegion } from '../../types/analysis';
import type { ResolvedDishAllergenReport } from '../../types/database';
import { ConfidenceMetric } from '../common/ConfidenceMetric';
import { SectionHeader } from '../common/SectionHeader';
import { AllergenBadge } from './AllergenBadge';
import { IngredientList } from './IngredientList';
import { RecipeSourcesAccordion } from './RecipeSourcesAccordion';

function CandidateCard({
  report,
  selected,
  onPress,
}: {
  report: ResolvedDishAllergenReport;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`Aday: ${report.dishNameTr}, yüzde ${Math.round(report.confidence * 100)}. İçindekiler ve kaynakları ${selected ? 'gizle' : 'göster'}`}
      style={[styles.candidate, { borderColor: selected ? brand.primary : surfaces.border }]}
    >
      <Text style={styles.candidateName}>{report.dishNameTr}</Text>
      <ConfidenceMetric value={report.confidence} />
      <View style={styles.candidateBadges}>
        {report.allergens.length > 0 ? (
          report.allergens.map((w) => <AllergenBadge key={w.allergen.id} warning={w} compact />)
        ) : (
          <Text style={styles.candidateEmpty}>Kayıtlı reçetede eşleşme yok</Text>
        )}
      </View>
    </Pressable>
  );
}

/** Durum 2 — AMBIGUOUS: kehribar uyarı, 2 aday kartı, birleşik olası alerjen uyarısı. Asla kesin sonuç olarak kilitlenmez. */
export function AmbiguousDishPanel({ region }: { region: AnalyzedRegion }) {
  const res = region.resolution;
  const { width } = useWindowDimensions();
  const [selectedIdx, setSelectedIdx] = useState<0 | 1 | null>(null);
  if (res.state !== 'AMBIGUOUS') return null;
  const c = decisionColors.AMBIGUOUS;
  const stacked = width < 340;
  const chosen = selectedIdx === null ? undefined : res.candidates[selectedIdx];
  const chosenRecord = chosen ? getDishById(chosen.dishId) : undefined;

  return (
    <View style={styles.root}>
      <View style={[styles.banner, { backgroundColor: c.bg, borderColor: c.border }]} accessibilityRole="alert">
        <AlertTriangle size={20} color={c.border} strokeWidth={iconStrokeWidth} />
        <Text style={[styles.bannerText, { color: c.text }]}>{ambiguousHeaderTr}</Text>
      </View>

      <View style={[styles.candidates, stacked && styles.candidatesStacked]}>
        {res.candidates.map((cand, i) => (
          <CandidateCard
            key={cand.dishId}
            report={cand}
            selected={selectedIdx === i}
            onPress={() => setSelectedIdx((cur) => (cur === i ? null : (i as 0 | 1)))}
          />
        ))}
      </View>

      <View style={styles.section}>
        <SectionHeader title="Birleşik Olası Alerjenler" />
        <Text style={styles.unionSub}>
          Her iki olasılık birlikte gösterilir; her alerjenin hangi adaydan geldiği belirtilmiştir.
        </Text>
        {res.combinedAllergens.length > 0 ? (
          res.combinedAllergens.map((w) => (
            <AllergenBadge key={w.allergen.id} warning={w} showContributions />
          ))
        ) : (
          <AllergenBadge tier="none_listed" />
        )}
      </View>

      <View style={styles.note}>
        <Info size={16} color={ink.secondary} strokeWidth={iconStrokeWidth} />
        <Text style={styles.noteText}>
          Kesin sonuç değildir. Bir adayı seçmek sonucu kesinleştirmez; inceleme amaçlıdır.
        </Text>
      </View>
      {res.requiresStaffConsultation ? <Text style={styles.staff}>{ambiguousStaffConsultationTr}</Text> : null}

      {chosen ? (
        <View style={styles.section}>
          <SectionHeader title={`${chosen.dishNameTr} — İçindekiler`} eyebrow="ADAY İNCELEMESİ" />
          <IngredientList dishId={chosen.dishId} />
          {chosen.sourceDiscrepancySummaryTr ? (
            <Text style={styles.noteText}>{chosen.sourceDiscrepancySummaryTr}</Text>
          ) : null}
          {chosenRecord ? <RecipeSourcesAccordion sources={chosenRecord.sources} initiallyOpen /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xl },
  banner: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.card,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  bannerText: { ...typography.body, fontFamily: fontFamilies.sansSemiBold, flex: 1, flexShrink: 1 },
  candidates: { flexDirection: 'row', gap: spacing.md },
  candidatesStacked: { flexDirection: 'column' },
  candidate: {
    flex: 1,
    minHeight: touchTarget,
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radii.card,
    borderWidth: 2,
    backgroundColor: surfaces.card,
  },
  candidateName: { ...typography.dishTitle, color: ink.primary },
  candidateBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  candidateEmpty: { ...typography.caption, color: ink.muted },
  section: { gap: spacing.md },
  unionSub: { ...typography.bodyMedium, color: ink.secondary },
  note: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.badge,
    backgroundColor: surfaces.cardSubtle,
    alignItems: 'flex-start',
  },
  noteText: { ...typography.bodyMedium, color: ink.secondary, flex: 1, flexShrink: 1 },
  staff: { ...typography.bodyMedium, color: ink.primary },
});
