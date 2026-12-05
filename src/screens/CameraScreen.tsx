import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { Camera, Images, X, Zap, ZapOff } from 'lucide-react-native';
import { useAppStore } from '../store/useAppStore';
import { brand, ink, overlay, surfaces } from '../theme/colors';
import { typography } from '../theme/typography';
import { radii, screenPaddingX, spacing, touchTarget } from '../theme/tokens';
import { cameraPillTr } from '../theme/brand';
import { EditorialButton } from '../components/common/EditorialButton';
import { EmptyState } from '../components/common/EmptyState';
import { IconButton } from '../components/common/IconButton';
import { pickTrayImageFromLibrary } from './helpers/pickTrayImage';

const CORNER = 28;
const CORNER_WEIGHT = 3;
const SHUTTER_RING = 80;
const SHUTTER_CORE = 64;

function CornerGuide({ width, height }: { width: number; height: number }) {
  const edge = { position: 'absolute' as const, width: CORNER, height: CORNER, borderColor: ink.inverse };
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <View style={[edge, { top: 0, left: 0, borderTopWidth: CORNER_WEIGHT, borderLeftWidth: CORNER_WEIGHT, borderTopLeftRadius: radii.thumbnail }]} />
      <View style={[edge, { top: 0, right: 0, borderTopWidth: CORNER_WEIGHT, borderRightWidth: CORNER_WEIGHT, borderTopRightRadius: radii.thumbnail }]} />
      <View style={[edge, { bottom: 0, left: 0, borderBottomWidth: CORNER_WEIGHT, borderLeftWidth: CORNER_WEIGHT, borderBottomLeftRadius: radii.thumbnail }]} />
      <View style={[edge, { bottom: 0, right: 0, borderBottomWidth: CORNER_WEIGHT, borderRightWidth: CORNER_WEIGHT, borderBottomRightRadius: radii.thumbnail }]} />
    </View>
  );
}

/** Kamera çekim ekranı: tam ekran önizleme, 4:3 çerçeve kılavuzu ve alt kontrol çubuğu. */
export function CameraScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const startAnalysis = useAppStore((s) => s.startAnalysis);
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);
  const [torch, setTorch] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [cameraKey, setCameraKey] = useState(0);

  const retryCamera = (): void => {
    setCameraError(false);
    setCameraReady(false);
    setCapturing(false);
    setCameraKey((k) => k + 1);
  };

  const close = (): void => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const pickFromLibrary = async (): Promise<void> => {
    const picked = await pickTrayImageFromLibrary();
    if (!picked) return;
    void startAnalysis({ imageUri: picked.uri, imageWidth: picked.width, imageHeight: picked.height });
    router.replace('/results');
  };

  const capture = async (): Promise<void> => {
    if (capturing || !cameraReady || !cameraRef.current) return;
    setCapturing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.9 });
      void startAnalysis({ imageUri: photo.uri, imageWidth: photo.width, imageHeight: photo.height });
      router.replace('/results');
    } catch {
      setCameraError(true);
      setCapturing(false);
    }
  };

  if (!permission) {
    return <View style={styles.blank} />;
  }

  if (!permission.granted || cameraError) {
    const denied = !permission.canAskAgain && !permission.granted;
    return (
      <SafeAreaView style={styles.permissionSafe}>
        <View style={styles.permissionClose}>
          <IconButton icon={X} onPress={close} accessibilityLabel="Kamerayı kapat" />
        </View>
        <View style={styles.permissionBody}>
          {cameraError ? (
            <EmptyState
              icon={Camera}
              title="Kamera kullanılamıyor"
              body="Kamera açılamadı veya fotoğraf çekilemedi. Galeriden bir tepsi fotoğrafı seçerek devam edebilirsiniz."
            />
          ) : (
            <EmptyState
              icon={Camera}
              title="Kamera izni gerekli"
              body="Tepsinizi fotoğraflayabilmemiz için kamera erişimine ihtiyaç var. Fotoğraf yalnızca cihazınızda ve seçtiğiniz çıkarım motoruna gönderilerek işlenir."
              action={
                denied
                  ? { label: 'Ayarları aç', onPress: () => void Linking.openSettings() }
                  : { label: 'İzin ver', onPress: () => void requestPermission() }
              }
            />
          )}
          {cameraError ? (
            <View style={styles.alt}>
              <EditorialButton label="Tekrar Dene" variant="primary" onPress={retryCamera} />
            </View>
          ) : null}
          <View style={styles.alt}>
            <EditorialButton
              label="Galeriden Tepsi Seç"
              variant="secondary"
              icon={Images}
              onPress={() => void pickFromLibrary()}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const frameWidth = screenWidth - screenPaddingX * 2;
  const frameHeight = (frameWidth * 3) / 4;

  return (
    <View style={styles.root}>
      <CameraView
        key={cameraKey}
        ref={cameraRef}
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        onCameraReady={() => setCameraReady(true)}
        onMountError={() => setCameraError(true)}
      />

      <View style={[styles.topArea, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
        <View style={styles.closeWrap}>
          <IconButton icon={X} tone="inverse" onPress={close} accessibilityLabel="Kamerayı kapat" />
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText}>{cameraPillTr}</Text>
        </View>
      </View>

      <View style={styles.frameWrap} pointerEvents="none">
        <CornerGuide width={frameWidth} height={frameHeight} />
      </View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.sideSlot}>
          <IconButton
            icon={Images}
            tone="inverse"
            onPress={() => void pickFromLibrary()}
            accessibilityLabel="Galeriden tepsi seç"
          />
        </View>
        <Pressable
          onPress={() => void capture()}
          disabled={capturing || !cameraReady}
          accessibilityRole="button"
          accessibilityLabel="Fotoğraf çek"
          accessibilityState={{ disabled: capturing || !cameraReady, busy: capturing }}
          style={[styles.shutterRing, (capturing || !cameraReady) && styles.shutterDisabled]}
        >
          {({ pressed }) => <View style={[styles.shutterCore, pressed && styles.shutterCorePressed]} />}
        </Pressable>
        <View style={styles.sideSlot}>
          <IconButton
            icon={torch ? Zap : ZapOff}
            tone="inverse"
            onPress={() => setTorch((v) => !v)}
            accessibilityLabel={torch ? 'Flaşı kapat' : 'Flaşı aç'}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: brand.warmDark },
  blank: { flex: 1, backgroundColor: surfaces.canvas },
  topArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  closeWrap: { alignSelf: 'flex-start', backgroundColor: overlay.pill, borderRadius: touchTarget / 2 },
  pill: {
    marginTop: spacing.sm,
    maxWidth: '100%',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.trayPhoto,
    backgroundColor: overlay.pill,
  },
  pillText: { ...typography.caption, color: ink.inverse, textAlign: 'center' },
  frameWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: brand.warmDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.xl,
  },
  sideSlot: { width: 56, alignItems: 'center' },
  shutterRing: {
    width: SHUTTER_RING,
    height: SHUTTER_RING,
    borderRadius: SHUTTER_RING / 2,
    borderWidth: 3,
    borderColor: ink.inverse,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterCore: { width: SHUTTER_CORE, height: SHUTTER_CORE, borderRadius: SHUTTER_CORE / 2, backgroundColor: ink.inverse },
  shutterCorePressed: { backgroundColor: surfaces.border },
  shutterDisabled: { opacity: 0.5 },
  permissionSafe: { flex: 1, backgroundColor: surfaces.canvas },
  permissionClose: { paddingHorizontal: spacing.sm, alignItems: 'flex-start' },
  permissionBody: { flex: 1, justifyContent: 'center', paddingHorizontal: screenPaddingX },
  alt: { paddingHorizontal: screenPaddingX },
});
