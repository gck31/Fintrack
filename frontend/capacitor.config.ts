import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.fintrack.app",
  appName: "FinTrack",
  webDir: "www",
  server: {
    url: process.env.CAPACITOR_SERVER_URL || "http://192.168.0.105:3000",
    cleartext: true,
    androidScheme: "http",
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
