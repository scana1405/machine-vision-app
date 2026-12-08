import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAppStore } from '../store/useAppStore';
import { brand, ink, surfaces } from '../theme/colors';
import { typography } from '../theme/typography';
import { hairline, radii, screenPaddingX, spacing, touchTarget } from '../theme/tokens';
import * as brandText from '../theme/brand';
import { EditorialButton } from '../components/common/EditorialButton';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { ConnectionStatus } from '../components/settings/ConnectionStatus';
import { SettingsCard } from '../components/settings/SettingsCard';

/** Sunucu bağlantısı (dinamik URL — APK yeniden derlemeden değiştirilebilir) ve akademik şeffaflık ekranı. */
export function SettingsScreen() {
  const router = useRouter();
  const apiBaseUrl = useAppStore((s) => s.apiBaseUrl);
  const setApiBaseUrl = useAppStore((s) => s.setApiBaseUrl);
  const resetEngineSettings = useAppStore((s) => s.resetEngineSettings);
  const healthCheck = useAppStore((s) => s.healthCheck);
  const modelInfo = useAppStore((s) => s.modelInfo);
  const testConnection = useAppStore((s) => s.testConnection);

  const [urlDraft, setUrlDraft] = useState(apiBaseUrl);
  const [urlError, setUrlError] = useState<string | undefined>();
  const [urlSaved, setUrlSaved] = useState(false);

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

  const rec = modelInfo?.recommendedThresholds;
  const fmt = (v: number): string => v.toFixed(2);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScreenHeader title="Sunucu ve Ayarlar" onBack={() => router.back()} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <SettingsCard
            title="Backend Sunucu Adresi"
            description="Model ve reçete veritabanı sunucusunun adresini buradan istediğiniz zaman değiştirebilirsiniz; yeni APK derlemeniz gerekmez."
            emphasized
          >
            <View style={styles.fieldBlock}>
              <Text style={styles.fieldLabel}>Sunucu URL</Text>
              <TextInput
                value={urlDraft}
                onChangeText={(v) => {
                  setUrlDraft(v);
                  setUrlSaved(false);
                }}
                placeholder="http://192.168.1.20:8000"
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
                <Text style={styles.savedText}>Sunucu adresi cihaza kaydedildi.</Text>
              ) : null}
            </View>
            <View style={styles.buttonRow}>
              <View style={styles.flex}>
                <EditorialButton label="Kaydet" variant="primary" onPress={saveUrl} />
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
            <ConnectionStatus health={healthCheck} />
            {modelInfo ? (
              <View style={styles.modelInfo}>
                <Text style={styles.fieldLabel}>
                  {modelInfo.modelName} {modelInfo.modelVersion}
                </Text>
                <Text style={styles.noteBody}>
                  {modelInfo.supportedDishIds.length} yemek sınıfı · {modelInfo.supportedCategories.length} üst kategori
                </Text>
                {rec ? (
                  <Text style={styles.mono}>
                    Eşikler: τ_cat {fmt(rec.categoryMin)} · τ_dish {fmt(rec.dishConfidentMin)} · δ_ambig{' '}
                    {fmt(rec.ambiguityMaxMargin)}
                  </Text>
                ) : null}
              </View>
            ) : null}
            <View style={styles.divider} />
            <Text style={styles.noteBody}>
              Uygulama yalnızca sunucudan dönen analiz, reçete ve alerjen sonuçlarını gösterir. Adres değiştiğinde
              buradan güncelleyip Kaydet düğmesine basmanız yeterlidir.
            </Text>
            <EditorialButton
              label="Varsayılan adrese dön"
              variant="ghost"
              fullWidth={false}
              onPress={() => void resetEngineSettings()}
            />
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
  noteBody: { ...typography.body, color: ink.secondary, flexShrink: 1 },
  mono: { ...typography.monoMetric, color: ink.secondary, flexShrink: 1 },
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
  institutionName: { ...typography.bodyMedium, color: ink.primary },
});
