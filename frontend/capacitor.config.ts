import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.fintrack.app",
  appName: "FinTrack",
  webDir: "out",
  server: {
    cleartext: true,
    androidScheme: "http",
    allowNavigation: ["192.168.*", "10.*", "172.16.*", "100.*", "localhost", "127.0.0.1"],
  },
  android: {
    allowMixedContent: true,
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    SystemBars: {
      insetsHandling: "css",
    },
  },
};

export default config;
