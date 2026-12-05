import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import type { ScanHistoryEntry } from '../../types/analysis';
import { ink, surfaces } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { cardPadding, hairline, iconStrokeWidth, radii, spacing, touchTarget } from '../../theme/tokens';

export interface RecentScansListProps {
  entries: readonly ScanHistoryEntry[];
  onOpen: (id: string) => void;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Tarih bilinmiyor';
  return d.toLocaleString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function modelNameOf(entry: ScanHistoryEntry): string {
  const { modelName } = entry.result;
  return modelName.length > 0 ? modelName : 'Model bilgisi yok';
}

/** Son taramaların (en fazla 3) sade listesi. */
export function RecentScansList({ entries, onOpen }: RecentScansListProps) {
  return (
    <View style={styles.list}>
      {entries.map((entry) => (
        <Pressable
          key={entry.id}
          accessibilityRole="button"
          accessibilityLabel={`${formatDate(entry.createdAt)} taraması, ${entry.dishCount} yemek bölgesi`}
          onPress={() => onOpen(entry.id)}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <View style={styles.text}>
            <Text style={styles.date}>{formatDate(entry.createdAt)}</Text>
            <Text style={styles.meta}>
              {entry.dishCount} yemek bölgesi · {modelNameOf(entry)}
            </Text>
          </View>
          <ChevronRight size={18} color={ink.muted} strokeWidth={iconStrokeWidth} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: touchTarget + spacing.md,
    paddingHorizontal: cardPadding,
    paddingVertical: spacing.md,
    borderRadius: radii.card,
    backgroundColor: surfaces.card,
    borderWidth: hairline,
    borderColor: surfaces.border,
  },
  pressed: { backgroundColor: surfaces.cardSubtle },
  text: { flex: 1, flexShrink: 1, gap: 2 },
  date: { ...typography.bodyMedium, color: ink.primary },
  meta: { ...typography.caption, color: ink.secondary },
});
