import { RouteProfile } from "../types";

class RouteStore {
  private profile: RouteProfile | null = null;

  setProfile(profile: RouteProfile) {
    this.profile = profile;
  }

  getProfile() {
    return this.profile;
  }
}

export const routeStore = new RouteStore();
