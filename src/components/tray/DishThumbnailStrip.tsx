import { useEffect, useRef } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Info, ShieldAlert } from 'lucide-react-native';
import { brand, ink, overlay, surfaces } from '../../theme/colors';
import { fontFamilies, typography } from '../../theme/typography';
import { iconStrokeWidth, radii, screenPaddingX, spacing } from '../../theme/tokens';
import type { AnalyzedRegion } from '../../types/analysis';
import { CategoryEyebrow } from '../common/CategoryEyebrow';
import { ConfidenceMetric, formatConfidencePct } from '../common/ConfidenceMetric';
import { RegionThumbnail } from './RegionThumbnail';
import { getAllergenCount, getRegionA11yLabel, getRegionTitle } from './regionPresentation';

const CARD_W = 132;
const GAP = spacing.md;
const THUMB_W = CARD_W - 2 * spacing.sm - 4;
const THUMB_H = 84;

interface DishThumbnailStripProps {
  regions: AnalyzedRegion[];
  selectedRegionId: string;
  onSelect: (regionId: string) => void;
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
}

function ConfidenceLine({ region }: { region: AnalyzedRegion }) {
  if (region.state === 'CONFIDENT') {
    return <ConfidenceMetric value={region.candidates[0]?.confidence ?? 0} />;
  }
  if (region.state === 'AMBIGUOUS') {
    const [a, b] = region.candidates;
    const pa = formatConfidencePct(a?.confidence ?? 0);
    const pb = formatConfidencePct(b?.confidence ?? 0);
    return <Text style={styles.mono}>{`%${pa} / %${pb}`}</Text>;
  }
  if (region.state === 'UNKNOWN_WITH_CATEGORY' && region.upperCategoryConfidence > 0) {
    return <ConfidenceMetric value={region.upperCategoryConfidence} label="kategori" />;
  }
  return <Text style={styles.mono}>—</Text>;
}

function AllergenCountLine({ region }: { region: AnalyzedRegion }) {
  const count = getAllergenCount(region);
  if (count === null) {
    return (
      <View style={styles.countRow}>
        <Info size={13} color={ink.muted} strokeWidth={iconStrokeWidth} />
        <Text style={[styles.countText, { color: ink.muted }]} numberOfLines={2}>
          Alerjen üretilmedi
        </Text>
      </View>
    );
  }
  if (count === 0) {
    return (
      <View style={styles.countRow}>
        <Info size={13} color={ink.muted} strokeWidth={iconStrokeWidth} />
        <Text style={[styles.countText, { color: ink.muted }]} numberOfLines={2}>
          Kayıtta eşleşme yok
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.countRow}>
      <ShieldAlert size={13} color={ink.secondary} strokeWidth={iconStrokeWidth} />
      <Text style={[styles.countText, { color: ink.secondary }]}>{`${count} olası alerjen`}</Text>
    </View>
  );
}

/** Kırpılmış yemek kartları şeridi; seçim değişince ilgili karta kayar. */
export function DishThumbnailStrip({
  regions,
  selectedRegionId,
  onSelect,
  imageUri,
  imageWidth,
  imageHeight,
}: DishThumbnailStripProps) {
  const listRef = useRef<FlatList<AnalyzedRegion>>(null);

  useEffect(() => {
    const index = regions.findIndex((r) => r.regionId === selectedRegionId);
    if (index >= 0) {
      listRef.current?.scrollToIndex({
        index,
        animated: index !== 0,
        viewPosition: 0,
        viewOffset: screenPaddingX,
      });
    }
  }, [selectedRegionId, regions]);

  return (
    <FlatList
      ref={listRef}
      horizontal
      data={regions}
      keyExtractor={(r) => r.regionId}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={() => <View style={{ width: GAP }} />}
      getItemLayout={(_, index) => ({ length: CARD_W + GAP, offset: screenPaddingX + index * (CARD_W + GAP), index })}
      contentOffset={{ x: 0, y: 0 }}
      onScrollToIndexFailed={(info) => {
        listRef.current?.scrollToOffset({ offset: Math.max(0, info.index * (CARD_W + GAP)), animated: false });
      }}
      renderItem={({ item }) => {
        const selected = item.regionId === selectedRegionId;
        return (
          <Pressable
            onPress={() => onSelect(item.regionId)}
            accessibilityRole="button"
            accessibilityLabel={getRegionA11yLabel(item)}
            accessibilityState={{ selected }}
            style={[styles.card, { borderColor: selected ? brand.primary : surfaces.border }]}
          >
            <View>
              <RegionThumbnail
                region={item}
                imageUri={imageUri}
                imageWidth={imageWidth}
                imageHeight={imageHeight}
                width={THUMB_W}
                height={THUMB_H}
              />
              <View style={styles.indexBadge}>
                <Text style={styles.indexText}>{item.displayIndex}</Text>
              </View>
            </View>
            <CategoryEyebrow categoryId={item.upperCategory} />
            <Text style={styles.title} numberOfLines={2}>
              {getRegionTitle(item)}
            </Text>
            <ConfidenceLine region={item} />
            <AllergenCountLine region={item} />
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: screenPaddingX },
  card: {
    width: CARD_W,
    padding: spacing.sm,
    gap: 4,
    borderRadius: radii.card,
    borderWidth: 2,
    backgroundColor: surfaces.card,
  },
  indexBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: radii.badge,
    backgroundColor: overlay.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexText: { ...typography.monoMetric, color: ink.inverse },
  title: { ...typography.bodyMedium, fontFamily: fontFamilies.sansSemiBold, color: ink.primary, minHeight: 40 },
  mono: { ...typography.monoMetric, color: ink.primary },
  countRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  countText: { ...typography.caption, flex: 1, flexShrink: 1 },
});
