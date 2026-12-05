import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { allergenSeverityColors, ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { cardPadding, hairline, iconStrokeWidth, radii, spacing, touchTarget } from '../../theme/tokens';
import { getAllergenById } from '../../data';
import { getAllergenIcon } from '../detail/allergenIcons';
import type { TgkGroupEntry } from './catalogData';

interface TgkGroupCardProps {
  entry: TgkGroupEntry;
}

/** TGK Ek-1 alerjen grubu kartı: numara, ikon, açıklama, eşlenen malzemeler ve gerekçe notları. */
export function TgkGroupCard({ entry }: TgkGroupCardProps) {
  const group = getAllergenById(entry.allergenId);
  const [notesOpen, setNotesOpen] = useState(false);
  if (!group) return null;
  const Icon = getAllergenIcon(group.iconName);
  const Chevron = notesOpen ? ChevronUp : ChevronDown;
  const neutral = allergenSeverityColors.none_listed;
  const hasMapping = entry.ingredientNamesTr.length > 0;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.number}>{String(group.tgkCode).padStart(2, '0')}</Text>
        <View style={styles.iconWrap}>
          <Icon size={22} color={ink.secondary} strokeWidth={iconStrokeWidth} />
        </View>
        <View style={styles.headTexts}>
          <Text style={styles.name}>{group.nameTr}</Text>
          <Text style={styles.desc}>{group.descriptionTr}</Text>
        </View>
      </View>

      <View style={styles.block}>
        <Text style={styles.blockTitle}>Veritabanında bu gruba eşlenen malzemeler</Text>
        {hasMapping ? (
          <View style={styles.chips}>
            {entry.ingredientNamesTr.map((n) => (
              <View key={n} style={styles.chip}>
                <Text style={styles.chipText}>{n}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={[styles.neutral, { backgroundColor: neutral.bg, borderColor: neutral.border }]}>
            <Text style={[styles.neutralText, { color: neutral.text }]}>
              Kayıtlı reçetelerde bu gruba eşlenen malzeme yok
            </Text>
          </View>
        )}
        <Text style={styles.count}>
          {entry.dishCount > 0
            ? `Bu alerjeni tetikleyebilen kayıtlı yemek sayısı: ${entry.dishCount}`
            : 'Kayıtlı yemeklerde bu alerjeni tetikleyen eşleşme bulunmuyor'}
        </Text>
      </View>

      {entry.basisNotesTr.length > 0 ? (
        <View>
          <Pressable
            onPress={() => setNotesOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: notesOpen }}
            accessibilityLabel={`${group.shortNameTr} eşleştirme gerekçeleri`}
            style={styles.notesToggle}
          >
            <Text style={styles.notesToggleText}>Eşleştirme gerekçeleri</Text>
            <Chevron size={18} color={ink.secondary} strokeWidth={iconStrokeWidth} />
          </Pressable>
          {notesOpen ? (
            <View style={styles.notes}>
              {entry.basisNotesTr.map((n) => (
                <Text key={n} style={styles.note}>{n}</Text>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.card,
    borderWidth: hairline,
    borderColor: surfaces.border,
    backgroundColor: surfaces.card,
    padding: cardPadding,
    gap: spacing.lg,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  number: { ...typography.monoMetric, color: ink.muted, width: 26, paddingTop: 3 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radii.thumbnail,
    backgroundColor: surfaces.cardSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headTexts: { flex: 1, flexShrink: 1, gap: 2 },
  name: { ...typography.sectionTitle, color: ink.primary },
  desc: { ...typography.bodyMedium, color: ink.secondary },
  block: { gap: spacing.sm },
  blockTitle: { ...typography.caption, color: ink.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.badge,
    backgroundColor: surfaces.cardSubtle,
    borderWidth: hairline,
    borderColor: surfaces.border,
    maxWidth: '100%',
  },
  chipText: { ...typography.bodyMedium, color: ink.primary, flexShrink: 1 },
  neutral: { padding: spacing.md, borderRadius: radii.badge, borderWidth: hairline },
  neutralText: { ...typography.bodyMedium },
  count: { ...typography.caption, color: ink.secondary },
  notesToggle: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderTopWidth: hairline,
    borderTopColor: surfaces.border,
  },
  notesToggleText: { ...typography.bodyMedium, color: ink.primary, flex: 1 },
  notes: { gap: spacing.sm, paddingBottom: spacing.xs },
  note: { ...typography.bodyMedium, color: ink.secondary },
});
