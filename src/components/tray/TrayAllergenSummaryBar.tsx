import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, Info } from 'lucide-react-native';
import { allergenSeverityColors, brand, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { iconStrokeWidth, radii, spacing, touchTarget } from '../../theme/tokens';
import { derivedFromRecipeLabelTr, derivedFromRecipeModalTr, noRecognizedDishSummaryTr, noneListedShortTr } from '../../theme/brand';
import type { TrayAnalysisResult } from '../../types/analysis';
import { AllergenBadge } from '../detail/AllergenBadge';
import { EditorialButton } from '../common/EditorialButton';
import { isUnknownRegion } from './regionPresentation';

interface TrayAllergenSummaryBarProps {
  result: TrayAnalysisResult;
}

/** Tepsi geneli birleşik olası alerjen özeti + "Reçete veritabanından türetildi" etiketi. */
export function TrayAllergenSummaryBar({ result }: TrayAllergenSummaryBarProps) {
  const [open, setOpen] = useState(false);
  const summary = result.trayAllergenSummary;
  const unknownCount = useMemo(() => result.regions.filter(isUnknownRegion).length, [result.regions]);
  const recognizedCount = result.regions.length - unknownCount;
  // Yalnızca kararsız (AMBIGUOUS) bölgelerden gelen adaylar "olası aday" olarak etiketlenir.
  const ambiguousOnlyDishIds = useMemo(() => {
    const confident = new Set<string>();
    const ambiguous = new Set<string>();
    for (const r of result.regions) {
      const res = r.resolution;
      if (res.state === 'CONFIDENT') confident.add(res.dish.dishId);
      else if (res.state === 'AMBIGUOUS') res.candidates.forEach((c) => ambiguous.add(c.dishId));
    }
    return new Set([...ambiguous].filter((id) => !confident.has(id)));
  }, [result.regions]);

  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>
          Tepsi Geneli Olası Alerjenler
        </Text>
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`${derivedFromRecipeLabelTr}. Açıklamayı aç`}
          style={styles.sourceTag}
          hitSlop={4}
        >
          <Info size={14} color={ink.secondary} strokeWidth={iconStrokeWidth} />
          <Text style={styles.sourceText} accessibilityRole="text">
            {derivedFromRecipeLabelTr}
          </Text>
        </Pressable>
      </View>

      {summary.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badges}>
          {summary.map((w) => (
            <AllergenBadge key={w.allergen.id} warning={w} compact />
          ))}
        </ScrollView>
      ) : (
        recognizedCount === 0 ? (
          <Text style={styles.empty}>{noRecognizedDishSummaryTr}</Text>
        ) : (
          <View style={styles.noneListed}>
            <Text style={styles.noneListedText}>{noneListedShortTr}</Text>
          </View>
        )
      )}

      {unknownCount > 0 ? (
        <View style={styles.warnRow}>
          <AlertCircle size={16} color={ink.secondary} strokeWidth={iconStrokeWidth} />
          <Text style={styles.warnText}>{`${unknownCount} bölge tanınamadı — bu bölgeler özete dahil değildir`}</Text>
        </View>
      ) : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.scrim}>
          <View style={styles.modalCard} accessibilityViewIsModal>
            <ScrollView contentContainerStyle={styles.modalContent}>
              <Text style={styles.modalTitle} accessibilityRole="header">
                {derivedFromRecipeLabelTr}
              </Text>
              <Text style={styles.modalBody}>{derivedFromRecipeModalTr}</Text>
              {summary.length > 0 ? (
                <View style={styles.contribList}>
                  {summary.map((w) => (
                    <View key={w.allergen.id} style={styles.contribItem}>
                      <Text style={styles.contribName}>{w.allergen.nameTr}</Text>
                      {w.contributions.map((c) => (
                        <Text key={`${c.dishId}-${c.certaintyType}`} style={styles.contribLine}>
                          {`${c.dishNameTr}${ambiguousOnlyDishIds.has(c.dishId) ? ' (olası aday)' : ''} · ${c.certaintyType === 'standard' ? 'standart reçete' : 'bazı tariflerde'}`}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              ) : null}
            </ScrollView>
            <EditorialButton label="Kapat" variant="secondary" onPress={() => setOpen(false)} fullWidth />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: surfaces.border,
    backgroundColor: surfaces.card,
  },
  headRow: { gap: 0 },
  title: { ...typography.sectionTitle, color: ink.primary },
  sourceTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: touchTarget,
    alignSelf: 'flex-start',
    marginLeft: -spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  sourceText: { ...typography.caption, color: ink.secondary, flexShrink: 1, flexWrap: 'wrap', textDecorationLine: 'underline' },
  badges: { gap: spacing.sm, paddingRight: spacing.sm },
  empty: { ...typography.bodyMedium, color: ink.secondary },
  noneListed: {
    padding: spacing.md,
    borderRadius: radii.badge,
    borderWidth: 1,
    backgroundColor: allergenSeverityColors.none_listed.bg,
    borderColor: allergenSeverityColors.none_listed.border,
  },
  noneListedText: { ...typography.bodyMedium, color: allergenSeverityColors.none_listed.text },
  warnRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.badge,
    backgroundColor: surfaces.cardSubtle,
  },
  warnText: { ...typography.bodyMedium, color: ink.secondary, flex: 1, flexShrink: 1 },
  scrim: { flex: 1, backgroundColor: surfaces.scrim, justifyContent: 'center', padding: spacing.xl },
  modalCard: {
    maxHeight: '80%',
    padding: spacing.lg,
    gap: spacing.lg,
    borderRadius: radii.card,
    backgroundColor: surfaces.card,
    borderWidth: 1,
    borderColor: surfaces.borderStrong,
  },
  modalContent: { gap: spacing.md },
  modalTitle: { ...typography.dishTitle, color: ink.primary },
  modalBody: { ...typography.body, color: ink.secondary },
  contribList: { gap: spacing.md, marginTop: spacing.sm },
  contribItem: { gap: 2, paddingLeft: spacing.md, borderLeftWidth: 2, borderLeftColor: brand.primary },
  contribName: { ...typography.bodyMedium, color: ink.primary },
  contribLine: { ...typography.caption, color: ink.secondary },
});
