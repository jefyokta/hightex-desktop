// Set the workspace before importing services that open stores or SQLite at module load.
export class WorkspaceRuntime {
  static root: string | undefined;
  static serverUrl: string | undefined;
  static profile: WorkspaceProfile | undefined;
  static migrating = false;
  static onSwitch?: () => void;
  private static changing = false;
  static get switching() { return this.changing; }
  static set switching(value: boolean) {
    this.changing = value;
    if (value) this.onSwitch?.();
  }
  static switchInterrupted = false;
  static protocolRegistered = false;
}
