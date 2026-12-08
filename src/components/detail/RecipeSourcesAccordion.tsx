import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronUp, ExternalLink } from 'lucide-react-native';
import { brand, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { iconStrokeWidth, radii, spacing, touchTarget } from '../../theme/tokens';
import type { RecipeSource } from '../../types/database';

interface RecipeSourcesAccordionProps {
  sources: RecipeSource[];
  initiallyOpen?: boolean;
}

/** ISO tarih (YYYY-MM-DD) -> GG.AA.YYYY (saat dilimi kayması olmaması için metin olarak ayrıştırılır). */
export function formatAccessDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}

/** Reçete kaynakları akordeonu: ≥2 kaynak, tıklanabilir ad, erişim tarihi, kaynaklar arası fark notu. */
export function RecipeSourcesAccordion({ sources, initiallyOpen = false }: RecipeSourcesAccordionProps) {
  const [open, setOpen] = useState(initiallyOpen);
  const Chevron = open ? ChevronUp : ChevronDown;

  const openUrl = (url: string) => {
    void Linking.openURL(url).catch(() => undefined);
  };

  return (
    <View style={styles.box}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Reçete kaynakları, ${sources.length} kaynak incelendi`}
        style={styles.header}
      >
        <Text style={styles.headerText}>{`Reçete Kaynakları (${sources.length})`}</Text>
        <Chevron size={20} color={ink.secondary} strokeWidth={iconStrokeWidth} />
      </Pressable>
      {open ? (
        <View style={styles.list}>
          {sources.map((s, idx) => (
            <View key={`${s.url}-${idx}`} style={styles.item}>
              <Pressable
                onPress={() => openUrl(s.url)}
                accessibilityRole="link"
                accessibilityLabel={`${s.sourceName}, harici bağlantı`}
                style={styles.link}
              >
                <Text style={styles.linkText}>{s.sourceName}</Text>
                <ExternalLink size={14} color={brand.primary} strokeWidth={iconStrokeWidth} />
              </Pressable>
              <Text style={styles.date}>{`Erişim: ${formatAccessDate(s.accessedAt)}`}</Text>
              {s.notableDifferencesTr ? <Text style={styles.diff}>{s.notableDifferencesTr}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radii.card, borderWidth: 1, borderColor: surfaces.border, backgroundColor: surfaces.card },
  header: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  headerText: { ...typography.sectionTitle, color: ink.primary, flex: 1 },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.lg },
  item: { gap: 2, borderTopWidth: 1, borderTopColor: surfaces.border, paddingTop: spacing.md },
  link: { minHeight: touchTarget, flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkText: { ...typography.bodyMedium, color: brand.primary, textDecorationLine: 'underline', flexShrink: 1 },
  date: { ...typography.monoMetric, fontSize: 12, lineHeight: 16, color: ink.muted },
  diff: { ...typography.bodyMedium, color: ink.secondary, marginTop: 4 },
});
