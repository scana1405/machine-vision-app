import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { AlertCircle, Camera, ScanSearch } from 'lucide-react-native';
import { ink, surfaces } from '../theme/colors';
import { typography } from '../theme/typography';
import { screenPaddingX, spacing } from '../theme/tokens';
import { staffConsultationTr } from '../theme/brand';
import { useAppStore } from '../store/useAppStore';
import type { TrayAnalysisResult } from '../types/analysis';
import { DisclaimerFooter } from '../components/common/DisclaimerFooter';
import { EditorialButton } from '../components/common/EditorialButton';
import { EmptyState } from '../components/common/EmptyState';
import { IconButton } from '../components/common/IconButton';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { AnalyzingOverlay } from '../components/tray/AnalyzingOverlay';
import { AnnotatedTrayCanvas } from '../components/tray/AnnotatedTrayCanvas';
import { DishThumbnailStrip } from '../components/tray/DishThumbnailStrip';
import { TrayAllergenSummaryBar } from '../components/tray/TrayAllergenSummaryBar';
import { DishDetailPanel } from '../components/detail/DishDetailPanel';

/** Analiz sonucu ekranı: analiz / hata / boş / sonuç durumlarını yönetir. */
export function ResultsScreen() {
  const router = useRouter();
  const analysis = useAppStore((s) => s.analysis);
  const cancelAnalysis = useAppStore((s) => s.cancelAnalysis);
  const clearAnalysis = useAppStore((s) => s.clearAnalysis);
  const leavingRef = useRef(false);

  useEffect(() => {
    if (analysis.status !== 'idle') {
      leavingRef.current = false;
      return;
    }
    if (!leavingRef.current) router.replace('/');
  }, [analysis.status, router]);

  const goHome = useCallback(() => {
    leavingRef.current = true;
    clearAnalysis();
    router.replace('/');
  }, [clearAnalysis, router]);

  if (analysis.status === 'analyzing') {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <AnalyzingOverlay
          {...(analysis.sourceImageUri ? { sourceImageUri: analysis.sourceImageUri } : {})}
          {...(analysis.progress ? { progress: analysis.progress } : {})}
          onCancel={() => {
            leavingRef.current = true;
            cancelAnalysis();
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
        />
      </SafeAreaView>
    );
  }

  if (analysis.status === 'error') {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <EmptyState
            icon={AlertCircle}
            title="Analiz tamamlanamadı"
            body={analysis.errorTr ?? 'Beklenmeyen bir sorun oluştu. Lütfen tekrar deneyiniz.'}
            action={{
              label: 'Sunucu Ayarlarını Aç',
              onPress: () => {
                leavingRef.current = true;
                clearAnalysis();
                router.replace('/settings');
              },
            }}
          />
          <View style={styles.centerAction}>
            <EditorialButton
              label="Tekrar Çek"
              variant="secondary"
              onPress={() => {
                leavingRef.current = true;
                clearAnalysis();
                router.replace('/camera');
              }}
            />
            <EditorialButton label="Ana Ekrana Dön" variant="ghost" onPress={goHome} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (analysis.status === 'done' && analysis.result) {
    return <ResultView result={analysis.result} />;
  }

  return <SafeAreaView style={styles.safe} />;
}

function ResultView({ result }: { result: TrayAnalysisResult }) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string>(result.regions[0]?.regionId ?? '');
  const hapticFor = useRef<string | null>(null);

  useEffect(() => {
    if (hapticFor.current === result.id) return;
    hapticFor.current = result.id;
    setSelectedId(result.regions[0]?.regionId ?? '');
    if (result.regions.length === 0) return;
    const anyKnown = result.regions.some((r) => r.state === 'CONFIDENT' || r.state === 'AMBIGUOUS');
    void Haptics.notificationAsync(
      anyKnown ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning,
    ).catch(() => undefined);
  }, [result.id, result.regions]);

  const handleSelect = useCallback((id: string) => {
    setSelectedId((cur) => {
      if (cur !== id) void Haptics.selectionAsync().catch(() => undefined);
      return id;
    });
  }, []);

  const goCamera = useCallback(() => router.replace('/camera'), [router]);
  const selected = result.regions.find((r) => r.regionId === selectedId) ?? result.regions[0];

  const metaParts = [
    `${result.modelName} ${result.modelVersion}`,
    `${Math.round(result.inferenceTimeMs)} ms`,
    'REST API',
  ];
  if (result.discardedRegionCount > 0) metaParts.push(`${result.discardedRegionCount} gürültü bölgesi elendi`);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScreenHeader
        title="Analiz Sonucu"
        onBack={() => router.replace('/')}
        right={<IconButton icon={Camera} onPress={goCamera} accessibilityLabel="Yeni tarama" />}
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.padded}>
          <Text style={styles.meta}>{metaParts.join(' · ')}</Text>
        </View>

        {result.regions.length === 0 || !selected ? (
          <View style={styles.padded}>
            <EmptyState
              icon={ScanSearch}
              title="Tepside yemek bölgesi ayrıştırılamadı"
              body={`Daha net bir açıdan, tepsinin tamamı görünecek şekilde yeniden çekmeyi deneyiniz. ${staffConsultationTr}.`}
              action={{ label: 'Yeniden Çek', onPress: goCamera }}
            />
          </View>
        ) : (
          <>
            <View style={styles.padded}>
              <AnnotatedTrayCanvas
                imageUri={result.imageUri}
                imageWidth={result.imageWidth}
                imageHeight={result.imageHeight}
                regions={result.regions}
                selectedRegionId={selected.regionId}
                onSelect={handleSelect}
              />
            </View>
            <View style={styles.padded}>
              <TrayAllergenSummaryBar result={result} />
            </View>
            <DishThumbnailStrip
              regions={result.regions}
              selectedRegionId={selected.regionId}
              onSelect={handleSelect}
              imageUri={result.imageUri}
              imageWidth={result.imageWidth}
              imageHeight={result.imageHeight}
            />
            <View style={styles.padded}>
              <DishDetailPanel
                region={selected}
                {...(result.thresholds ? { thresholds: result.thresholds } : {})}
                onRetake={goCamera}
              />
            </View>
          </>
        )}

        <View style={styles.padded}>
          <DisclaimerFooter variant="full" />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: surfaces.canvas },
  center: { flex: 1, justifyContent: 'center', paddingHorizontal: screenPaddingX },
  centerAction: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  scroll: { paddingBottom: spacing.xxl, gap: spacing.lg },
  padded: { paddingHorizontal: screenPaddingX },
  meta: { ...typography.monoMetric, fontSize: 12, lineHeight: 16, color: ink.muted },
});
