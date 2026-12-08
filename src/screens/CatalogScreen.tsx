import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import type { ListRenderItem } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AlertCircle, PackageOpen, RefreshCw } from 'lucide-react-native';
import { brand, ink, surfaces } from '../theme/colors';
import { typography } from '../theme/typography';
import { screenPaddingX, spacing } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { EmptyState } from '../components/common/EmptyState';
import { EditorialButton } from '../components/common/EditorialButton';
import { IconButton } from '../components/common/IconButton';
import { DisclaimerFooter } from '../components/common/DisclaimerFooter';
import { CatalogTabs } from '../components/catalog/CatalogTabs';
import type { CatalogTabId } from '../components/catalog/CatalogTabs';
import { CategoryFilterChips } from '../components/catalog/CategoryFilterChips';
import type { CategoryFilter } from '../components/catalog/CategoryFilterChips';
import { CatalogDishCard } from '../components/catalog/CatalogDishCard';
import { TgkGroupCard } from '../components/catalog/TgkGroupCard';
import type { CatalogDishEntry, TgkGroupEntry } from '../components/catalog/catalogData';

const DISH_INTRO_TR =
  'Alerjenler, sunucudaki reçete ve malzeme–alerjen eşleştirme veritabanından türetilir; görüntüden tespit edilmez.';
const TGK_SOURCE_TR =
  'Türk Gıda Kodeksi Gıda Etiketleme ve Tüketicileri Bilgilendirme Yönetmeliği, Ek-1';

export function CatalogScreen() {
  const router = useRouter();
  const listRef = useRef<FlatList<CatalogDishEntry | TgkGroupEntry>>(null);
  const catalog = useAppStore((s) => s.catalog);
  const fetchCatalog = useAppStore((s) => s.fetchCatalog);

  const [tab, setTab] = useState<CatalogTabId>('dishes');
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (catalog.status === 'idle') {
      void fetchCatalog();
    }
  }, [catalog.status, fetchCatalog]);

  const allDishes = useMemo(() => catalog.data?.dishes ?? [], [catalog.data]);
  const tgkEntries = useMemo(() => catalog.data?.tgkGroups ?? [], [catalog.data]);
  const serverCategories = useMemo(() => catalog.data?.categories ?? [], [catalog.data]);
  const visibleDishes = useMemo(
    () => (filter === 'all' ? allDishes : allDishes.filter((e) => e.categoryId === filter)),
    [allDishes, filter],
  );

  const toggle = useCallback((id: string) => setExpandedId((cur) => (cur === id ? null : id)), []);

  const openSimilar = useCallback(
    (id: string) => {
      const target = allDishes.find((e) => e.id === id);
      if (!target) return;
      let list = visibleDishes;
      if (filter !== 'all' && target.categoryId !== filter) {
        setFilter('all');
        list = allDishes;
      }
      setExpandedId(id);
      const index = list.findIndex((e) => e.id === id);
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
        allDishes={allDishes}
        expanded={expandedId === item.id}
        onToggle={toggle}
        onOpenSimilar={openSimilar}
      />
    ),
    [allDishes, expandedId, toggle, openSimilar],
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
            categories={serverCategories}
            onChange={(f) => {
              setFilter(f);
              setExpandedId(null);
            }}
          />
        </>
      ) : (
        <Text style={styles.intro}>{`Kaynak: ${TGK_SOURCE_TR}. Aşağıdaki eşlemeler sunucudaki kayıtlı reçetelerden gelir.`}</Text>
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
      <ScreenHeader
        title="Reçete ve TGK Rehberi"
        onBack={() => router.back()}
        right={<IconButton icon={RefreshCw} onPress={() => void fetchCatalog()} accessibilityLabel="Kataloğu yenile" />}
      />

      {catalog.status === 'loading' || catalog.status === 'idle' ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={brand.primary} />
          <Text style={styles.loadingText}>Sunucudan katalog yükleniyor...</Text>
        </View>
      ) : catalog.status === 'error' ? (
        <View style={styles.center}>
          <EmptyState
            icon={AlertCircle}
            title="Katalog yüklenemedi"
            body={catalog.errorTr ?? 'Sunucudan reçete kataloğu alınamadı.'}
            action={{ label: 'Tekrar Dene', onPress: () => void fetchCatalog() }}
          />
          <View style={styles.errorAction}>
            <EditorialButton label="Sunucu Ayarlarını Aç" variant="secondary" onPress={() => router.push('/settings')} />
          </View>
        </View>
      ) : tab === 'dishes' ? (
        <FlatList<CatalogDishEntry>
          ref={listRef as React.Ref<FlatList<CatalogDishEntry>>}
          key="dishes"
          data={visibleDishes}
          keyExtractor={(e) => e.id}
          renderItem={renderDish}
          extraData={expandedId}
          ListEmptyComponent={
            <EmptyState
              icon={PackageOpen}
              title="Kayıtlı yemek yok"
              body="Bu kategoride sunucuda kayıtlı yemek bulunmuyor."
            />
          }
          {...common}
        />
      ) : (
        <FlatList<TgkGroupEntry>
          key="tgk"
          data={tgkEntries}
          keyExtractor={(e) => e.group.id}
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
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: screenPaddingX, gap: spacing.md },
  loadingText: { ...typography.bodyMedium, color: ink.secondary },
  errorAction: { marginTop: spacing.xs },
  content: { paddingHorizontal: screenPaddingX, paddingBottom: spacing.xxl },
  header: { gap: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  intro: { ...typography.bodyMedium, color: ink.secondary },
  sep: { height: spacing.md },
  footer: { paddingTop: spacing.xl },
});
