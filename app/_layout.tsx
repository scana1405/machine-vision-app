import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { fontAssets } from '../src/theme/typography';
import { surfaces } from '../src/theme/colors';
import { useAppStore } from '../src/store/useAppStore';

/** Hidrasyon takılırsa uygulamanın açılışını en fazla bu kadar geciktir. */
const HYDRATE_TIMEOUT_MS = 1500;

void SplashScreen.preventAutoHideAsync();

/** Kök yerleşim: font yükleme, güvenli alan sağlayıcısı ve ekran yığını. */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets);

  const hydrated = useAppStore((s) => s.hydrated);
  const [hydrateTimedOut, setHydrateTimedOut] = useState(false);

  useEffect(() => {
    void useAppStore.getState().hydrate().catch(() => undefined);
    const timer = setTimeout(() => setHydrateTimedOut(true), HYDRATE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  const ready = (fontsLoaded || fontError) && (hydrated || hydrateTimedOut);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: surfaces.canvas },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="camera" />
        <Stack.Screen name="results" />
        <Stack.Screen name="catalog" />
        <Stack.Screen name="settings" />
      </Stack>
    </SafeAreaProvider>
  );
}
