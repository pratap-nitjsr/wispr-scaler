import type { ExpoConfig } from "expo/config";

const config: ExpoConfig = {
  name: "ASHA Saathi",
  slug: "asha-saathi",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "ashasaathi",
  userInterfaceStyle: "light",
  icon: "./assets/icon.png",
  android: {
    package: "in.ashasaathi.mobile",
    // EAS cloud builds receive the gitignored file through a secret file variable.
    googleServicesFile:
      process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json",
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      backgroundColor: "#1C604C",
    },
    permissions: ["POST_NOTIFICATIONS"],
  },
  ios: {
    bundleIdentifier: "in.ashasaathi.mobile",
    supportsTablet: true,
    googleServicesFile:
      process.env.GOOGLE_SERVICE_INFO_PLIST ?? "./GoogleService-Info.plist",
    infoPlist: { UIBackgroundModes: ["remote-notification"] },
  },
  plugins: [
    "@react-native-firebase/app",
    "@react-native-firebase/auth",
    [
      "expo-audio",
      {
        microphonePermission:
          "Allow ASHA Saathi to record this voice note for transcription.",
        enableBackgroundRecording: false,
        enableBackgroundPlayback: false,
      },
    ],
    [
      "expo-notifications",
      { icon: "./assets/notification-icon.png", color: "#1C604C" },
    ],
    ["expo-secure-store", { configureAndroidBackup: true }],
    [
      "expo-build-properties",
      {
        android: {
          usesCleartextTraffic: process.env.EXPO_PUBLIC_ALLOW_HTTP === "true",
        },
        ios: { useFrameworks: "static" },
      },
    ],
  ],
};

export default config;
