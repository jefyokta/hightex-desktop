import Store from "electron-store";
import { StartupUpdates } from "../utilities/startup-updates";

const store = new Store<{ state?: unknown }>({ name: "startup-updates" });

export const startupUpdatesService = new StartupUpdates({
  get: () => store.get("state"),
  set: (value) => store.set("state", value),
});
