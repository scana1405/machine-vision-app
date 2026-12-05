import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BookOpen, Camera, Images, SlidersHorizontal } from 'lucide-react-native';
import { useAppStore } from '../store/useAppStore';
import type { MockScenarioId } from '../types/inference';
import { brand, ink, surfaces } from '../theme/colors';
import { typography } from '../theme/typography';
import { cardPadding, hairline, radii, screenPaddingX, spacing } from '../theme/tokens';
import * as brandText from '../theme/brand';
import { confirmAction } from './helpers/confirm';
import { EditorialButton } from '../components/common/EditorialButton';
import { IconButton } from '../components/common/IconButton';
import { TrayIllustrationSvg } from '../components/home/TrayIllustrationSvg';
import { CaptureHintCard } from '../components/home/CaptureHintCard';
import { ScenarioStrip } from '../components/home/ScenarioStrip';
import { RecentScansList } from '../components/home/RecentScansList';
import { pickTrayImageFromLibrary } from './helpers/pickTrayImage';

function engineLabel(mode: string, apiBaseUrl: string): string {
  if (mode === 'mock') return 'Motor: Mock (Demo)';
  if (mode === 'rest_api') {
    const host = apiBaseUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return host ? `REST API · ${host}` : 'REST API · adres girilmedi';
  }
  return 'Motor: On-Device (Yakında)';
}

/** Ana ekran: marka, tepsi eylemleri, çekim ipucu, demo senaryoları ve son taramalar. */
export function HomeScreen() {
  const router = useRouter();
  const engineMode = useAppStore((s) => s.engineMode);
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);
  const history = useAppStore((s) => s.history);
  const startAnalysis = useAppStore((s) => s.startAnalysis);
  const startDemoScenario = useAppStore((s) => s.startDemoScenario);
  const openHistoryEntry = useAppStore((s) => s.openHistoryEntry);
  const clearScanHistory = useAppStore((s) => s.clearScanHistory);

  const handlePickFromLibrary = async (): Promise<void> => {
    const picked = await pickTrayImageFromLibrary();
    if (!picked) return;
    void startAnalysis({ imageUri: picked.uri, imageWidth: picked.width, imageHeight: picked.height });
    router.push('/results');
  };

  const handleScenario = (id: MockScenarioId): void => {
    void startDemoScenario(id);
    router.push('/results');
  };

  const handleOpenHistory = (id: string): void => {
    if (openHistoryEntry(id)) router.push('/results');
  };

  const handleClearHistory = (): void => {
    confirmAction({
      titleTr: 'Geçmiş temizlensin mi?',
      messageTr: 'Cihazdaki tüm son tarama kayıtları silinir. Bu işlem geri alınamaz.',
      confirmLabelTr: 'Temizle',
      destructive: true,
      onConfirm: () => void clearScanHistory(),
    });
  };

  const recent = history.slice(0, 3);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topBar}>
          <View style={styles.brandBlock}>
            <Text style={styles.brandName} accessibilityRole="header">
              {brandText.appName}
            </Text>
            <Text style={styles.brandSubtitle}>{brandText.subtitle}</Text>
          </View>
          <View style={styles.topActions}>
            <IconButton
              icon={BookOpen}
              onPress={() => router.push('/catalog')}
              accessibilityLabel="Reçete ve TGK Rehberi"
            />
            <IconButton
              icon={SlidersHorizontal}
              onPress={() => router.push('/settings')}
              accessibilityLabel="Model ve Ayarlar"
            />
          </View>
        </View>

        <View style={styles.hero}>
          <View style={styles.illustration}>
            <TrayIllustrationSvg width={240} />
          </View>
          <Text style={styles.heroBody}>
            Tepsinizin fotoğrafını çekin; tanınan yemekler kayıtlı reçetelerle eşleştirilir ve olası alerjenler
            reçete veritabanından türetilir.
          </Text>
          <View style={styles.heroActions}>
            <EditorialButton
              label="Tepsiyi Fotoğrafla"
              icon={Camera}
              onPress={() => router.push('/camera')}
              accessibilityHint="Kamerayı açar"
            />
            <EditorialButton
              label="Galeriden Tepsi Seç"
              icon={Images}
              variant="secondary"
              onPress={() => void handlePickFromLibrary()}
              accessibilityHint="Galeriden bir tepsi fotoğrafı seçer ve analiz eder"
            />
          </View>
        </View>

        <CaptureHintCard />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Aktif çıkarım motoru: ${engineLabel(engineMode, apiBaseUrl)}`}
          accessibilityHint="Ayarları açar"
          onPress={() => router.push('/settings')}
          style={({ pressed }) => [styles.engineRow, pressed && styles.engineRowPressed]}
        >
          <Text style={styles.engineText} numberOfLines={1}>
            {engineLabel(engineMode, apiBaseUrl)}
          </Text>
        </Pressable>

        {engineMode === 'mock' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Demo Senaryoları</Text>
            <Text style={styles.sectionNote}>Fotoğrafsız, hazır model çıktısıyla çalışır</Text>
            <ScenarioStrip onSelect={handleScenario} />
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Son Taramalar</Text>
          {recent.length > 0 ? (
            <>
              <RecentScansList entries={recent} onOpen={handleOpenHistory} />
              <EditorialButton
                label="Geçmişi temizle"
                variant="ghost"
                fullWidth={false}
                onPress={handleClearHistory}
              />
            </>
          ) : (
            <Text style={styles.emptyText}>Henüz tarama yok. İlk tepsinizi fotoğraflayarak başlayın.</Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: surfaces.canvas },
  content: {
    paddingHorizontal: screenPaddingX,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  topBar: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  brandBlock: { flex: 1, flexShrink: 1 },
  brandName: { ...typography.display, color: ink.primary },
  brandSubtitle: { ...typography.caption, color: ink.secondary, marginTop: 2 },
  topActions: { flexDirection: 'row', marginRight: -spacing.sm },
  hero: {
    backgroundColor: surfaces.card,
    borderRadius: radii.card,
    borderWidth: hairline,
    borderColor: surfaces.border,
    padding: cardPadding,
    gap: spacing.lg,
  },
  illustration: { alignItems: 'center', paddingTop: spacing.xs },
  heroBody: { ...typography.body, color: ink.secondary, flexShrink: 1 },
  heroActions: { gap: spacing.md },
  engineRow: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.md,
    borderRadius: radii.badge,
    borderWidth: hairline,
    borderColor: surfaces.border,
    backgroundColor: surfaces.card,
  },
  engineRowPressed: { backgroundColor: brand.primaryTint },
  engineText: { ...typography.monoMetric, color: ink.secondary },
  section: { gap: spacing.sm },
  sectionTitle: { ...typography.sectionTitle, color: ink.primary },
  sectionNote: { ...typography.caption, color: ink.secondary, marginBottom: spacing.xs },
  emptyText: { ...typography.body, color: ink.secondary },
});
