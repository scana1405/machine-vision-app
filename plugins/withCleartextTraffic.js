const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Android 9+ cihazlarda APK içinde hem http:// (örn. http://192.168.x.x:8000)
 * hem de https:// sunucu adreslerine izin vermek için usesCleartextTraffic=true ekler.
 */
module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (app && app.$) {
      app.$['android:usesCleartextTraffic'] = 'true';
    }
    return mod;
  });
};
