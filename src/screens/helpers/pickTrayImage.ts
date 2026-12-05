import { notifyUser } from './confirm';

import * as ImagePicker from 'expo-image-picker';

export interface PickedTrayImage {
  uri: string;
  width: number;
  height: number;
}

/** Galeriden tek bir tepsi fotoğrafı seçer; izin reddedilirse Türkçe uyarı verip null döner. */
export async function pickTrayImageFromLibrary(): Promise<PickedTrayImage | null> {
  try {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      notifyUser(
        'Galeri izni gerekli',
        'Tepsi fotoğrafını seçebilmek için galeri erişimine izin vermeniz gerekir. İzni cihaz ayarlarından açabilirsiniz.',
      );
      return null;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      quality: 1,
    });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset) return null;
    return { uri: asset.uri, width: asset.width, height: asset.height };
  } catch {
    notifyUser('Fotoğraf seçilemedi', 'Galeriye erişilirken bir sorun oluştu. Lütfen tekrar deneyin.');
    return null;
  }
}
