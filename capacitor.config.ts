import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.voxelplan.architect',
  appName: 'VoxelPlan',
  webDir: 'dist',
  android: {
    backgroundColor: '#090d16',
    allowMixedContent: false
  }
};

export default config;
