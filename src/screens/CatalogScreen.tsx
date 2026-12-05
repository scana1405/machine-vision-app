import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import type { ListRenderItem } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { PackageOpen } from 'lucide-react-native';
import { ink, surfaces } from '../theme/colors';
import { typography } from '../theme/typography';
import { screenPaddingX, spacing } from '../theme/tokens';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { EmptyState } from '../components/common/EmptyState';
import { DisclaimerFooter } from '../components/common/DisclaimerFooter';
import { CatalogTabs } from '../components/catalog/CatalogTabs';
import type { CatalogTabId } from '../components/catalog/CatalogTabs';
import { CategoryFilterChips } from '../components/catalog/CategoryFilterChips';
import type { CategoryFilter } from '../components/catalog/CategoryFilterChips';
import { CatalogDishCard } from '../components/catalog/CatalogDishCard';
import { TgkGroupCard } from '../components/catalog/TgkGroupCard';
import { buildDishEntries, buildTgkGroupEntries } from '../components/catalog/catalogData';
import type { CatalogDishEntry, TgkGroupEntry } from '../components/catalog/catalogData';

const DISH_INTRO_TR =
  'Alerjenler, reçetelerin malzeme–alerjen eşleştirme tablosundan türetilir; görüntüden tespit edilmez.';
const TGK_SOURCE_TR =
  'Türk Gıda Kodeksi Gıda Etiketleme ve Tüketicileri Bilgilendirme Yönetmeliği, Ek-1';

export function CatalogScreen() {
  const router = useRouter();
  const listRef = useRef<FlatList<CatalogDishEntry | TgkGroupEntry>>(null);
  const [tab, setTab] = useState<CatalogTabId>('dishes');
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const allDishes = useMemo(() => buildDishEntries(), []);
  const tgkEntries = useMemo(() => buildTgkGroupEntries(allDishes), [allDishes]);
  const visibleDishes = useMemo(
    () => (filter === 'all' ? allDishes : allDishes.filter((e) => e.dish.categoryId === filter)),
    [allDishes, filter],
  );

  const toggle = useCallback((id: string) => setExpandedId((cur) => (cur === id ? null : id)), []);

  const openSimilar = useCallback(
    (id: string) => {
      const target = allDishes.find((e) => e.dish.id === id);
      if (!target) return;
      let list = visibleDishes;
      if (filter !== 'all' && target.dish.categoryId !== filter) {
        setFilter('all');
        list = allDishes;
      }
      setExpandedId(id);
      const index = list.findIndex((e) => e.dish.id === id);
      if (index >= 0) {
        setTimeout(() => {
          listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0 });
        }, 60);
      }
    },
    [allDishes, filter, visibleDishes],
  );

  const renderDish: ListRenderItem<CatalogDishEntry> = useCallback(
    ({ item }) => (
      <CatalogDishCard
        entry={item}
        expanded={expandedId === item.dish.id}
        onToggle={toggle}
        onOpenSimilar={openSimilar}
      />
    ),
    [expandedId, toggle, openSimilar],
  );

  const renderTgk: ListRenderItem<TgkGroupEntry> = useCallback(
    ({ item }) => <TgkGroupCard entry={item} />,
    [],
  );

  const header = (
    <View style={styles.header}>
      <CatalogTabs
        value={tab}
        onChange={(t) => {
          setTab(t);
          setExpandedId(null);
        }}
      />
      {tab === 'dishes' ? (
        <>
          <Text style={styles.intro}>{DISH_INTRO_TR}</Text>
          <CategoryFilterChips
            value={filter}
            onChange={(f) => {
              setFilter(f);
              setExpandedId(null);
            }}
          />
        </>
      ) : (
        <Text style={styles.intro}>{`Kaynak: ${TGK_SOURCE_TR}. Aşağıdaki eşlemeler yalnızca bu uygulamanın kayıtlı reçetelerine aittir.`}</Text>
      )}
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      <DisclaimerFooter variant="compact" />
    </View>
  );

  const common = {
    contentContainerStyle: styles.content,
    ListHeaderComponent: header,
    ListFooterComponent: footer,
    ItemSeparatorComponent: Separator,
    showsVerticalScrollIndicator: false,
    keyboardShouldPersistTaps: 'handled' as const,
    onScrollToIndexFailed: (info: { averageItemLength: number; index: number }) => {
      listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
    },
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <ScreenHeader title="Reçete ve TGK Rehberi" onBack={() => router.back()} />
      {tab === 'dishes' ? (
        <FlatList<CatalogDishEntry>
          // FlatList ref tipi iki liste için ortak tutulur.
          ref={listRef as React.Ref<FlatList<CatalogDishEntry>>}
          key="dishes"
          data={visibleDishes}
          keyExtractor={(e) => e.dish.id}
          renderItem={renderDish}
          extraData={expandedId}
          ListEmptyComponent={
            <EmptyState
              icon={PackageOpen}
              title="Kayıtlı yemek yok"
              body="Bu kategoride henüz kayıtlı yemek yok. ML sınıfları belirlendiğinde veritabanına eklenecek."
            />
          }
          {...common}
        />
      ) : (
        <FlatList<TgkGroupEntry>
          key="tgk"
          data={tgkEntries}
          keyExtractor={(e) => e.allergenId}
          renderItem={renderTgk}
          {...common}
        />
      )}
    </SafeAreaView>
  );
}

function Separator() {
  return <View style={styles.sep} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: surfaces.canvas },
  content: { paddingHorizontal: screenPaddingX, paddingBottom: spacing.xxl },
  header: { gap: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  intro: { ...typography.bodyMedium, color: ink.secondary },
  sep: { height: spacing.md },
  footer: { paddingTop: spacing.xl },
});
