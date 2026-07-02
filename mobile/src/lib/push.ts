import { setNotificationHandler, getPermissionsAsync, requestPermissionsAsync, getExpoPushTokenAsync, setNotificationChannelAsync, AndroidImportance } from "expo-notifications";
import Constants from "expo-constants";
import { Platform } from "react-native";

if (Platform.OS !== "web") {
  setNotificationHandler({
    handleNotification: async () =>
      ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }) as any,
  });
}

export async function registerForPush(): Promise<{ token: string; platform: string } | null> {
  if (Platform.OS === "web") return null;
  try {
    if (Platform.OS === "android") {
      await setNotificationChannelAsync("default", { name: "default", importance: AndroidImportance.MAX });
    }
    const existing = await getPermissionsAsync();
    let status = existing.status;
    if (status !== "granted") {
      const req = await requestPermissionsAsync();
      status = req.status;
    }
    if (status !== "granted") return null;
    const projectId =
      (Constants.expoConfig as any)?.extra?.eas?.projectId || (Constants as any)?.easConfig?.projectId;
    const tokenResp = await getExpoPushTokenAsync(projectId ? { projectId } : ({} as any));
    return { token: tokenResp.data, platform: Platform.OS };
  } catch {
    return null;
  }
}