import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.voxelplan.architect',
  appName: 'CraftLayer',
  webDir: 'dist',
  android: {
    backgroundColor: '#eef2f7',
    allowMixedContent: false
  }
};

export default config;
