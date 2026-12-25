import { DeepLinkService } from "../service/deep-link-service";

type FileOpenCallback = (filePath: string) => void;
type CliOpenCallback = (args: string[]) => void | Promise<void>;

export class FileOpenManager {
  private pendingFiles: string[] = [];
  private pendingLinks: string[] = [];
  private ready = false;
  private extensions: string[];

  get hasPendingOpens() {
    return this.pendingFiles.length > 0 || this.pendingLinks.length > 0;
  }

  constructor(
    private readonly callback: FileOpenCallback,
    private readonly onCli?: CliOpenCallback,
    extensions: string[] = [".hightex", ".hts", ".ht"],
    private readonly onDeepLink?: (url: string) => Promise<void>,
  ) {
    this.extensions = extensions.map((e) =>
      e.startsWith(".") ? e.toLowerCase() : `.${e.toLowerCase()}`,
    );
  }

  static isDocumentFile(filepath: string) {
    return filepath.endsWith(".hightex");
  }

  bootstrap(app: Electron.App) {
    const lock = app.requestSingleInstanceLock();

    if (!lock) {
      app.quit();
      return;
    }

    app.on("open-file", (event, filePath) => {
      event.preventDefault();

      if (!this.isSupported(filePath)) return;

      this.openOrQueue(filePath);
    });

    app.on("second-instance", (_event, argv) => {
      const deeplink = DeepLinkService.isDeepLink(argv);
      if (deeplink) {
        if (!this.ready) {
          this.pendingLinks.push(deeplink.toString());
          return;
        }
        void this.handleLink(deeplink.toString());
        return;
      }
      const file = this.extractFromArgs(argv);
      if (!file) {
        void this.onCli?.(argv);
        return;
      }

      this.openOrQueue(file);
    });
  }

  flush() {
    this.ready = true;
    for (const url of this.pendingLinks.splice(0)) void this.handleLink(url);
    for (const file of this.pendingFiles) {
      this.emit(file);
    }

    this.pendingFiles = [];

    const startupLink = DeepLinkService.isDeepLink(process.argv);
    if (startupLink) void this.handleLink(startupLink.toString());
    const startupFile = this.extractFromArgs(process.argv);

    if (startupFile) {
      this.emit(startupFile);
    }
  }

  private openOrQueue(filePath: string) {
    if (this.ready) this.emit(filePath);
    else this.pendingFiles.push(filePath);
  }

  private emit(filePath: string) {
    try {
      this.callback(filePath);
    } catch (error) {
      console.error(
        "[FileOpenManager] Failed to handle file:",
        filePath,
        error,
      );
    }
  }

  private async handleLink(url: string) {
    try {
      if (this.onDeepLink) await this.onDeepLink(url);
      else await new DeepLinkService(url).handle();
    } catch (error) {
      console.error("[FileOpenManager] Failed to handle deep link:", error);
    }
  }

  private extractFromArgs(args: string[]) {
    return args.find(
      (arg) => !arg.startsWith("hightex://") && this.isSupported(arg),
    );
  }

  private isSupported(filePath: string) {
    const lower = filePath.toLowerCase();

    return this.extensions.some((ext) => lower.endsWith(ext));
  }
}
