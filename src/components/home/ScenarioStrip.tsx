import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FileDiff, GitCompare, HelpCircle, Layers } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { MOCK_SCENARIOS, MOCK_SCENARIO_ORDER } from '../../services/inference/mockScenarios';
import type { MockScenarioId } from '../../types/inference';
import { brand, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { cardPadding, hairline, iconStrokeWidth, radii, screenPaddingX, spacing } from '../../theme/tokens';

const SCENARIO_ICONS: Record<MockScenarioId, LucideIcon> = {
  standard_tray: Layers,
  ambiguous_tray: GitCompare,
  unknown_tray: HelpCircle,
  source_discrepancy_tray: FileDiff,
};

const SHORT_DESCRIPTIONS: Record<MockScenarioId, string> = {
  standard_tray: 'Dört yemek de kesin eşleşir',
  ambiguous_tray: 'Benzer iki yemek arasında kararsızlık',
  unknown_tray: 'Çorba — Yemek tanınamadı',
  source_discrepancy_tray: 'Kaynaklar arası tarif farkı',
};

export interface ScenarioStripProps {
  onSelect: (id: MockScenarioId) => void;
}

/** Mock modda görünen, 4 hazır senaryoyu açan yatay şerit. */
export function ScenarioStrip({ onSelect }: ScenarioStripProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.content}
      style={styles.scroll}
    >
      {MOCK_SCENARIO_ORDER.map((id) => {
        const Icon = SCENARIO_ICONS[id];
        const scenario = MOCK_SCENARIOS[id];
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={`${scenario.titleTr} demo senaryosu`}
            accessibilityHint="Hazır model çıktısıyla sonuç ekranını açar"
            onPress={() => {
              void Haptics.selectionAsync();
              onSelect(id);
            }}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <Icon size={20} color={brand.primary} strokeWidth={iconStrokeWidth} />
            <Text style={styles.title}>{scenario.titleTr}</Text>
            <Text style={styles.desc}>{SHORT_DESCRIPTIONS[id]}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Ekran dolgusunu aşıp kenardan kenara kaydırma.
  scroll: { marginHorizontal: -screenPaddingX },
  content: { paddingHorizontal: screenPaddingX, gap: spacing.md },
  card: {
    width: 168,
    minHeight: 112,
    padding: cardPadding,
    gap: spacing.xs,
    borderRadius: radii.card,
    backgroundColor: surfaces.card,
    borderWidth: hairline,
    borderColor: surfaces.border,
  },
  pressed: { backgroundColor: surfaces.cardSubtle, borderColor: surfaces.borderStrong },
  title: { ...typography.sectionTitle, color: ink.primary, marginTop: spacing.xs },
  desc: { ...typography.caption, color: ink.secondary, flexShrink: 1 },
});
