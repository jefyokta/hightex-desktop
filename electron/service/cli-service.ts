import { app, BrowserWindow, ipcMain } from "electron";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { renameSync, unlinkSync, writeFileSync } from "node:fs";
import { PDFService } from "./pdf-service";
import type { IpcMainEvent } from "electron";
import { StrippedArg } from "@main/utilities/stripped-arg";
import { Snapshot } from "@main/database/models/snapshot";
import { describeError } from "../../src/exception/error-description";
import {
  resolveCategoryPreviewInput,
  type CategoryPreviewInput,
} from "../utilities/category-preview-input";

export function writeCliResult(path: string | undefined, result: unknown) {
  if (!path) return;
  writeFileAtomic(path, new TextEncoder().encode(JSON.stringify(result)));
}

function writeFileAtomic(path: string, contents: Uint8Array) {
  const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, contents);
    renameSync(temporary, path);
  } catch (cause) {
    try {
      unlinkSync(temporary);
    } catch {}
    throw cause;
  }
}

type CliDocument = {
  id: string;
  title: string;
  updatedAt?: Date | string;
};

export class CLIService {
  constructor(
    private readonly args: string[],
    private window: BrowserWindow | null,
    private readonly options: { setExitCode?: boolean } = {},
  ) {}

  private markFailure() {
    if (this.options.setExitCode !== false) process.exitCode = 1;
  }

  async handle() {
    const [command] = this.args;

    switch (command) {
      case "compile":
        await this.compile();
        break;

      case "document":
      case "documents":
      case "docs":
        await this.documents();
        break;

      case "version":
      case "-v":
      case "--version":
        console.log(app.getVersion());
        break;

      default:
        return;
    }
  }

  get unstrippedArgs() {
    return this.args.slice(1).filter((s) => !s.startsWith("--"));
  }

  get strippedArgs() {
    return this.args
      .slice(1)
      .filter((s) => s.startsWith("--"))
      .map((s) => new StrippedArg(s));
  }

  private async documents() {
    const resultPath = this.option("result");
    try {
      const documents = await this.getDocuments();
      if (resultPath) {
        this.writeJsonResult(resultPath, {
          ok: true,
          documents: documents.map(({ id, title, updatedAt }) => ({
            id,
            title,
            updatedAt,
          })),
        });
        return;
      }
      if (documents.length === 0) {
        console.log("No documents available.");
        return;
      }
      for (const document of documents) {
        const title = document.title || "Untitled";
        console.log(`${document.id}\t${title}`);
      }
    } catch (error) {
      const description = describeError(error);
      console.error(description.message);
      this.writeJsonResult(resultPath, { ok: false, error: description });
      this.markFailure();
    }
  }

  private async compile() {
    if (this.strippedArgs.find((r) => r.key === "s" || r.key === "snapshot")) {
      await this.compileSnapshot();
      return;
    }

    const resultPath = this.option("result");
    const id = this.requestArgument(0, "id");

    if (!id) {
      console.error("Missing Document Id");
      this.markFailure();
      this.writeCompileResult(resultPath, {
        ok: false,
        documentId: "",
        error: { message: "Missing Document Id" },
      });
      return;
    }

    try {
      const documents = await this.getDocuments();
      const document = documents.find((item) => item.id === id);

      if (!document) {
        console.error(`Document not found: ${id}`);
        this.markFailure();

        if (documents.length > 0) {
          console.error("Available documents:");
          for (const item of documents) {
            console.error(`- ${item.id}\t${item.title || "Untitled"}`);
          }
        }

        this.writeCompileResult(resultPath, {
          ok: false,
          documentId: id,
          error: { message: `Document not found: ${id}` },
        });
        return;
      }

      const formatPath = this.option("category-format");
      let categoryPreview: CategoryPreviewInput | undefined;
      if (formatPath !== undefined) {
        if (!formatPath)
          throw Error("Provide a valid .hxc file or source folder with --category-format=<path>");
        const category = this.option("category");
        categoryPreview = await resolveCategoryPreviewInput(formatPath, {
          categoryId: category === undefined ? undefined : Number(category),
          resourceVersion: this.option("version"),
          minDesktopVersion: this.option("min-desktop"),
        });
      }

      const pdf = new PDFService(this.flag("watermark"));
      const buffer = await pdf.generate(id, (message, percent) => {
        console.log(`${percent}% ${message}`);
      }, categoryPreview);

      const saveTo =
        this.requestArgument(1, "out") ?? this.requestArgument(1, "output");

      const output = saveTo ?? join(app.getPath("downloads"), `${id}.pdf`);

      writeFileAtomic(output, buffer);

      console.log(`Saved to ${output}`);
      this.writeCompileResult(resultPath, {
        ok: true,
        documentId: id,
        output,
        ...(categoryPreview && {
          categoryId: categoryPreview.identity.categoryId,
          resourceVersion: categoryPreview.identity.resourceVersion,
          digest: categoryPreview.identity.digest,
        }),
      });
    } catch (error) {
      const description = describeError(error);
      console.error(description.message);
      this.markFailure();
      this.writeCompileResult(resultPath, { ok: false, documentId: id, error: description });
    }
  }

  private async compileSnapshot() {
    const snapshotId =
      this.requestArgument(0, "snapshot") ?? this.requestArgument(0, "s");
    const saveTo =
      this.requestArgument(1, "out") ?? this.requestArgument(1, "output");
    const snapshot = Snapshot.with("comments").find(snapshotId);
    if (!snapshot) {
      this.markFailure();
      console.error("Snapshot not found");
    }
    console.log(snapshotId, saveTo);
  }
  private async getDocuments(): Promise<CliDocument[]> {
    if (!this.window || this.window.isDestroyed()) {
      throw new Error("CLI document commands require a renderer window.");
    }

    const requestId = randomUUID();
    const responseChannel = `cli:documents:response:${requestId}`;

    return await new Promise((resolve, reject) => {
      let resend: ReturnType<typeof setInterval> | undefined;
      const cleanup = () => {
        clearTimeout(timeout);
        if (resend) clearInterval(resend);
        ipcMain.removeListener(responseChannel, handleResponse);
      };

      const timeout = setTimeout(() => {
        cleanup();
        reject(new Error("Timed out while reading documents from renderer."));
      }, 15000);

      const handleResponse = (_event: IpcMainEvent, payload: unknown) => {
        cleanup();
        const result = payload as
          | { documents?: CliDocument[]; error?: string }
          | undefined;

        if (result?.error) {
          reject(new Error(result.error));
          return;
        }

        resolve(Array.isArray(result?.documents) ? result.documents : []);
      };

      ipcMain.once(responseChannel, handleResponse);

      const sendRequest = () => {
        if (!this.window || this.window.isDestroyed()) return;
        this.window.webContents.send("cli:documents:request", requestId);
      };
      sendRequest();
      resend = setInterval(sendRequest, 250);
    });
  }

  private option(key: string) {
    return this.strippedArgs.find((arg) => arg.key === key)?.value;
  }

  private flag(key: string) {
    const argument = this.strippedArgs.find((arg) => arg.key === key);
    if (!argument) return false;
    if (argument.value) throw new Error(`--${key} does not accept a value`);
    return true;
  }

  private writeCompileResult(path: string | undefined, result: CategoryCompileResult) {
    this.writeJsonResult(path, result);
  }

  private writeJsonResult(path: string | undefined, result: unknown) {
    try {
      writeCliResult(path, result);
    } catch (error) {
      console.error(
        `Could not write CLI result: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private requestArgument(pos: number, key?: string) {
    let result;
    if (key) {
      result = this.strippedArgs.find((s) => s.key == key);
    }
    if (result) return result.value;

    return this.unstrippedArgs[pos];
  }
}
