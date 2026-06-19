import * as Location from "expo-location";

export type LocationPermissionState = {
  foregroundGranted: boolean;
  backgroundGranted: boolean;
  canAskAgainForeground: boolean;
  canAskAgainBackground: boolean;
  statusText: string;
};

function summarize(
  foreground: Location.PermissionResponse | null,
  background: Location.PermissionResponse | null,
  statusText: string,
): LocationPermissionState {
  return {
    foregroundGranted: foreground?.status === "granted",
    backgroundGranted: background?.status === "granted",
    canAskAgainForeground: foreground?.canAskAgain ?? false,
    canAskAgainBackground: background?.canAskAgain ?? false,
    statusText,
  };
}

export async function getCurrentLocationPermissionState(): Promise<LocationPermissionState> {
  try {
    const foreground = await Location.getForegroundPermissionsAsync();
    let background: Location.PermissionResponse | null = null;
    try {
      background = await Location.getBackgroundPermissionsAsync();
    } catch {
      background = null;
    }
    return summarize(
      foreground,
      background,
      foreground.granted
        ? "Foreground location granted"
        : "Foreground location unavailable",
    );
  } catch (error) {
    return summarize(
      null,
      null,
      `Location permission status unavailable: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function ensureForegroundLocationPermission(): Promise<LocationPermissionState> {
  try {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.status === "granted") {
      return summarize(current, null, "Foreground location granted");
    }
    if (!current.canAskAgain) {
      return summarize(current, null, "Foreground location permission denied");
    }
    const requested = await Location.requestForegroundPermissionsAsync();
    return summarize(
      requested,
      null,
      requested.status === "granted"
        ? "Foreground location granted"
        : "Foreground location permission denied",
    );
  } catch (error) {
    return summarize(
      null,
      null,
      `Foreground location request failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function requestBackgroundLocationPermissionIfUseful(): Promise<LocationPermissionState> {
  const foreground = await ensureForegroundLocationPermission();
  if (!foreground.foregroundGranted) return foreground;

  try {
    const foregroundResponse = await Location.getForegroundPermissionsAsync();
    const background = await Location.requestBackgroundPermissionsAsync();
    return summarize(
      foregroundResponse,
      background,
      background.status === "granted"
        ? "Background location granted"
        : "Background location denied; foreground beacons remain available",
    );
  } catch (error) {
    return {
      ...foreground,
      statusText: `Background location request failed: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

export async function requestSafetyLocationPermissions() {
  return requestBackgroundLocationPermissionIfUseful();
}
