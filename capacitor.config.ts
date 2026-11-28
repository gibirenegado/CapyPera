import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.capypera.app',
  appName: 'CapyPera',
  webDir: 'dist',
  android: {
    backgroundColor: '#FAF7F2',
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
