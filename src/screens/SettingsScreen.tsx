import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { useAppStore } from '../store/useAppStore';
import { DEFAULT_THRESHOLDS } from '../services/decision/DecisionPolicyEngine';
import { MOCK_SCENARIOS, MOCK_SCENARIO_ORDER } from '../services/inference/mockScenarios';
import type { ThresholdConfig } from '../types/decision';
import type { EngineId } from '../types/inference';
import { brand, ink, surfaces } from '../theme/colors';
import { typography } from '../theme/typography';
import { hairline, iconStrokeWidth, radii, screenPaddingX, spacing, touchTarget } from '../theme/tokens';
import * as brandText from '../theme/brand';
import { EditorialButton } from '../components/common/EditorialButton';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { ConnectionStatus } from '../components/settings/ConnectionStatus';
import { SegmentedControl } from '../components/settings/SegmentedControl';
import { SettingsCard } from '../components/settings/SettingsCard';
import { ThresholdRow } from '../components/settings/ThresholdRow';

const ENGINE_OPTIONS = [
  { value: 'mock', label: 'Mock (Demo)' },
  { value: 'rest_api', label: 'REST API' },
  { value: 'on_device', label: 'On-Device (Yakında)' },
] as const;

interface ThresholdDef {
  key: keyof ThresholdConfig;
  nameTr: string;
  symbol: string;
  descriptionTr: string;
}

const MAIN_THRESHOLDS: readonly ThresholdDef[] = [
  {
    key: 'categoryMin',
    nameTr: 'Üst Kategori Eşiği',
    symbol: 'τ_cat',
    descriptionTr: 'Üst kategorinin kabul edilmesi için gereken en düşük güven; altında bölge tanınamadı sayılır.',
  },
  {
    key: 'dishConfidentMin',
    nameTr: 'Yemek Kesinlik Eşiği',
    symbol: 'τ_dish',
    descriptionTr: 'Tek bir yemeğin kesin eşleşme sayılması için gereken en düşük güven.',
  },
  {
    key: 'ambiguityMaxMargin',
    nameTr: 'Kararsızlık Marjı',
    symbol: 'δ_ambig',
    descriptionTr: 'İlk iki aday arasındaki fark bundan küçükse model kararsız sayılır.',
  },
];

const ADVANCED_THRESHOLDS: readonly ThresholdDef[] = [
  {
    key: 'detectionMin',
    nameTr: 'Bölge Tespit Eşiği',
    symbol: 'detectionMin',
    descriptionTr: 'Bu değerin altındaki bölgeler gürültü sayılıp elenir.',
  },
  {
    key: 'ambiguityMinTop1',
    nameTr: 'Kararsızlık 1. Aday Alt Sınırı',
    symbol: 'ambiguityMinTop1',
    descriptionTr: 'En olası adayın bu değerin altında kalması durumunda yemek tanınamadı sayılır.',
  },
  {
    key: 'ambiguityMinTop2',
    nameTr: 'Kararsızlık 2. Aday Alt Sınırı',
    symbol: 'ambiguityMinTop2',
    descriptionTr: 'İkinci adayın kararsızlık sayılması için gereken en düşük güven.',
  },
];

/** Model bağlantısı, karar eşikleri denetçisi ve akademik şeffaflık ekranı. */
export function SettingsScreen() {
  const router = useRouter();
  const engineMode = useAppStore((s) => s.engineMode);
  const setEngineMode = useAppStore((s) => s.setEngineMode);
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);
  const setApiBaseUrl = useAppStore((s) => s.setApiBaseUrl);
  const resetEngineSettings = useAppStore((s) => s.resetEngineSettings);
  const scenarioId = useAppStore((s) => s.scenarioId);
  const setScenario = useAppStore((s) => s.setScenario);
  const thresholds = useAppStore((s) => s.thresholds);
  const setThresholds = useAppStore((s) => s.setThresholds);
  const resetThresholds = useAppStore((s) => s.resetThresholds);
  const healthCheck = useAppStore((s) => s.healthCheck);
  const modelInfo = useAppStore((s) => s.modelInfo);
  const testConnection = useAppStore((s) => s.testConnection);

  const [urlDraft, setUrlDraft] = useState(apiBaseUrl);
  const [urlError, setUrlError] = useState<string | undefined>();
  const [urlSaved, setUrlSaved] = useState(false);
  const [thresholdErrors, setThresholdErrors] = useState<Partial<Record<keyof ThresholdConfig, string[]>>>({});
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    setUrlDraft(apiBaseUrl);
    setUrlError(undefined);
  }, [apiBaseUrl]);

  const runTest = (): void => {
    const res = setApiBaseUrl(urlDraft);
    setUrlError(res.ok ? undefined : res.errorTr);
    setUrlSaved(res.ok);
    if (!res.ok) return;
    void testConnection({ apiBaseUrl: urlDraft.trim() });
  };

  const saveUrl = (): void => {
    const res = setApiBaseUrl(urlDraft);
    setUrlError(res.ok ? undefined : res.errorTr);
    setUrlSaved(res.ok);
  };

  const changeThreshold = (key: keyof ThresholdConfig, next: number): string[] => {
    const res = setThresholds({ [key]: next });
    setThresholdErrors((prev) => ({ ...prev, [key]: res.ok ? undefined : res.errorsTr }));
    return res.ok ? [] : res.errorsTr;
  };

  const restRecommended = modelInfo?.recommendedThresholds;
  const t = thresholds;
  const fmt = (v: number): string => v.toFixed(2);

  const renderThreshold = (def: ThresholdDef) => (
    <ThresholdRow
      key={def.key}
      nameTr={def.nameTr}
      symbol={def.symbol}
      descriptionTr={def.descriptionTr}
      value={thresholds[def.key]}
      defaultValue={DEFAULT_THRESHOLDS[def.key]}
      onChange={(next) => changeThreshold(def.key, next)}
      errorsTr={thresholdErrors[def.key] ?? []}
    />
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScreenHeader title="Model ve Ayarlar" onBack={() => router.back()} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <SettingsCard title="Çıkarım Motoru" description="Yemek tanıma sonuçlarının hangi kaynaktan geldiğini seçin.">
            <SegmentedControl<EngineId>
              options={ENGINE_OPTIONS}
              value={engineMode}
              onChange={setEngineMode}
              accessibilityLabel="Çıkarım motoru"
            />
            {engineMode === 'on_device' ? (
              <Text style={styles.note}>Model paketi bekleniyor. Cihaz içi motor henüz kullanılamıyor.</Text>
            ) : null}
          </SettingsCard>

          {engineMode === 'mock' ? (
            <SettingsCard
              title="Demo Senaryosu"
              description="Mock modda fotoğraf ne olursa olsun seçili senaryonun hazır model çıktısı kullanılır."
            >
              <View style={styles.radioList} accessibilityRole="radiogroup">
                {MOCK_SCENARIO_ORDER.map((id) => {
                  const selected = id === scenarioId;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={MOCK_SCENARIOS[id].titleTr}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setScenario(id);
                      }}
                      style={({ pressed }) => [
                        styles.radioRow,
                        selected && styles.radioRowSelected,
                        pressed && !selected && styles.radioRowPressed,
                      ]}
                    >
                      <View style={[styles.radioDot, selected && styles.radioDotSelected]}>
                        {selected ? <View style={styles.radioDotInner} /> : null}
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.radioTitle}>{MOCK_SCENARIOS[id].titleTr}</Text>
                        <Text style={styles.radioDesc}>{MOCK_SCENARIOS[id].descriptionTr}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </SettingsCard>
          ) : null}

          <SettingsCard
            title="REST API"
            description="Eğitilmiş model sunucusuna bağlanmak için adresi girin. Sunucu /v1/health ve /v1/analyze-tray uç noktalarını sağlamalıdır."
            emphasized={engineMode === 'rest_api'}
          >
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>Sunucu adresi</Text>
              <TextInput
                value={urlDraft}
                onChangeText={(v) => {
                  setUrlDraft(v);
                  setUrlSaved(false);
                }}
                placeholder="http://192.168.x.x:8000"
                placeholderTextColor={ink.muted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="done"
                onSubmitEditing={saveUrl}
                accessibilityLabel="Sunucu adresi"
                style={[styles.input, urlError ? styles.inputError : null]}
              />
              {urlError ? (
                <Text style={styles.errorText} accessibilityLiveRegion="polite">
                  {urlError}
                </Text>
              ) : urlSaved ? (
                <Text style={styles.savedText}>Adres kaydedildi.</Text>
              ) : null}
            </View>
            <View style={styles.buttonRow}>
              <View style={styles.flex}>
                <EditorialButton label="Kaydet" variant="secondary" onPress={saveUrl} />
              </View>
              <View style={styles.flex}>
                <EditorialButton
                  label="Bağlantıyı Test Et"
                  variant="secondary"
                  loading={healthCheck.status === 'checking'}
                  onPress={runTest}
                />
              </View>
            </View>
            {engineMode === 'mock' ? (
              <Text style={styles.noteBody}>
                Şu an Mock (Demo) motoru etkin; bu test yalnızca REST sunucusuna erişimi denetler.
              </Text>
            ) : null}
            <ConnectionStatus health={healthCheck} />
            {modelInfo ? (
              <View style={styles.modelInfo}>
                <Text style={styles.fieldLabel}>
                  {modelInfo.modelName} {modelInfo.modelVersion}
                </Text>
                <Text style={styles.noteBody}>
                  {modelInfo.supportedDishIds.length} yemek sınıfı · {modelInfo.supportedCategories.length} üst kategori
                </Text>
                {restRecommended ? (
                  <>
                    <Text style={styles.mono}>
                      Önerilen: τ_cat {fmt(restRecommended.categoryMin)} · τ_dish {fmt(restRecommended.dishConfidentMin)} ·
                      δ_ambig {fmt(restRecommended.ambiguityMaxMargin)}
                    </Text>
                    <EditorialButton
                      label="Önerilen eşikleri uygula"
                      variant="secondary"
                      onPress={() => {
                        const res = setThresholds(restRecommended);
                        setThresholdErrors(res.ok ? {} : { categoryMin: res.errorsTr });
                      }}
                    />
                  </>
                ) : null}
              </View>
            ) : null}
            <View style={styles.divider} />
            <Text style={styles.noteBody}>
              Varsayılan motor ve adres derleme sırasında .env dosyasındaki EXPO_PUBLIC_INFERENCE_MODE ve
              EXPO_PUBLIC_API_BASE_URL değerlerinden gelir.
            </Text>
            <EditorialButton
              label="Ortam varsayılanına dön"
              variant="ghost"
              fullWidth={false}
              onPress={() => void resetEngineSettings()}
            />
          </SettingsCard>

          <SettingsCard
            title="Karar Eşikleri Denetçisi"
            description="Model olasılıklarının dört karar durumuna nasıl çevrildiğini buradan izleyebilir ve değiştirebilirsiniz."
          >
            {MAIN_THRESHOLDS.map(renderThreshold)}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: advancedOpen }}
              onPress={() => setAdvancedOpen((v) => !v)}
              style={({ pressed }) => [styles.advancedToggle, pressed && styles.radioRowPressed]}
            >
              {advancedOpen ? (
                <ChevronDown size={18} color={brand.primary} strokeWidth={iconStrokeWidth} />
              ) : (
                <ChevronRight size={18} color={brand.primary} strokeWidth={iconStrokeWidth} />
              )}
              <Text style={styles.advancedLabel}>Gelişmiş</Text>
            </Pressable>
            {advancedOpen ? ADVANCED_THRESHOLDS.map(renderThreshold) : null}

            <EditorialButton
              label="Varsayılanlara Sıfırla"
              variant="secondary"
              onPress={() => {
                resetThresholds();
                setThresholdErrors({});
              }}
            />
          </SettingsCard>

          <SettingsCard title="Karar kuralları">
            <View style={styles.rules}>
              <Text style={styles.rule}>
                <Text style={styles.ruleName}>Kesin: </Text>
                üst kategori güveni en az {fmt(t.categoryMin)}, yemek güveni en az {fmt(t.dishConfidentMin)} ve ilk iki aday
                arasındaki fark en az {fmt(t.ambiguityMaxMargin)} ise.
              </Text>
              <Text style={styles.rule}>
                <Text style={styles.ruleName}>Kararsız: </Text>
                iki bilinen aday birbirine {fmt(t.ambiguityMaxMargin)} marjından yakınsa ya da kesinlik eşiği geçilemeyip
                güçlü bir ikinci aday varsa; iki olasılık birlikte gösterilir.
              </Text>
              <Text style={styles.rule}>
                <Text style={styles.ruleName}>Kategori biliniyor: </Text>
                üst kategori geçildi ama yemek sınıfı belirlenemedi ya da "diğer" baskınsa; alerjen üretilmez.
              </Text>
              <Text style={styles.rule}>
                <Text style={styles.ruleName}>Tanınamadı: </Text>
                üst kategori güveni {fmt(t.categoryMin)} altında kaldıysa; alerjen üretilmez, yemekhane personeline
                danışılır.
              </Text>
            </View>
          </SettingsCard>

          <SettingsCard title="Akademik Şeffaflık">
            <Text style={styles.noteBody}>{brandText.academicTransparencyTr}</Text>
            <View style={styles.divider} />
            <Text style={styles.institutionName}>{brandText.institution.universityTr}</Text>
            <Text style={styles.noteBody}>
              {brandText.institution.projectTr} · {brandText.institution.topicTr}
            </Text>
          </SettingsCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: surfaces.canvas },
  flex: { flex: 1, flexShrink: 1 },
  content: {
    paddingHorizontal: screenPaddingX,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  note: { ...typography.caption, color: ink.secondary },
  noteBody: { ...typography.body, color: ink.secondary, flexShrink: 1 },
  mono: { ...typography.monoMetric, color: ink.secondary, flexShrink: 1 },
  radioList: { gap: spacing.sm },
  radioRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    minHeight: touchTarget,
    padding: spacing.md,
    borderRadius: radii.button,
    borderWidth: hairline,
    borderColor: surfaces.border,
    backgroundColor: surfaces.card,
  },
  radioRowSelected: { borderColor: brand.primary, borderWidth: 2, backgroundColor: brand.primaryTint },
  radioRowPressed: { backgroundColor: surfaces.cardSubtle },
  radioDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: ink.muted,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  radioDotSelected: { borderColor: brand.primary },
  radioDotInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: brand.primary },
  radioTitle: { ...typography.bodyMedium, color: ink.primary },
  radioDesc: { ...typography.caption, color: ink.secondary, marginTop: 2, flexShrink: 1 },
  fieldBlock: { gap: spacing.xs },
  fieldLabel: { ...typography.bodyMedium, color: ink.primary },
  input: {
    ...typography.monoMetric,
    minHeight: touchTarget + 4,
    paddingHorizontal: spacing.md,
    borderRadius: radii.button,
    borderWidth: hairline,
    borderColor: surfaces.borderStrong,
    backgroundColor: surfaces.canvas,
    color: ink.primary,
  },
  inputError: { borderColor: brand.primary, borderWidth: 2 },
  errorText: { ...typography.caption, color: brand.primaryPressed },
  savedText: { ...typography.caption, color: ink.secondary },
  buttonRow: { flexDirection: 'row', gap: spacing.sm },
  modelInfo: { gap: spacing.sm },
  divider: { height: hairline, backgroundColor: surfaces.border },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touchTarget,
    borderRadius: radii.button,
  },
  advancedLabel: { ...typography.sectionTitle, color: brand.primary },
  rules: { gap: spacing.md },
  rule: { ...typography.body, color: ink.secondary, flexShrink: 1 },
  ruleName: { fontFamily: typography.sectionTitle.fontFamily, color: ink.primary },
  institutionName: { ...typography.bodyMedium, color: ink.primary },
});
