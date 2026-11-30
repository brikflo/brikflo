import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.brikflo.app',
  appName: 'Brikflo',
  webDir: 'public',
  server: {
    url: 'https://brikflo-eight.vercel.app',
    cleartext: false,
    allowNavigation: ['brikflo-eight.vercel.app'],
  },
};

export default config;
