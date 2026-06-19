import * as Location from "expo-location";

export async function requestSafetyLocationPermissions() {
  const foreground = await Location.requestForegroundPermissionsAsync();
  let background: Location.PermissionResponse | null = null;
  try {
    background = await Location.requestBackgroundPermissionsAsync();
  } catch {
    background = null;
  }

  return {
    foregroundGranted: foreground.status === "granted",
    backgroundGranted: background?.status === "granted",
  };
}
