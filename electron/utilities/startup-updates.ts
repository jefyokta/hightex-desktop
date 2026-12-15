type StartupSnapshot = {
  appVersion?: string;
  directory?: string;
  formats?: string;
};

type StartupPending = {
  app?: { from: string | null; to: string };
  categories?: boolean;
  snapshot: StartupSnapshot;
};

type StartupUpdatesRecord = {
  schema: 1;
  acknowledged?: StartupSnapshot;
  pending?: StartupPending;
};

type StartupUpdatesStorage = {
  get(): unknown;
  set(value: StartupUpdatesRecord): void;
};

export interface StartupUpdatesStatus {
  pending: boolean;
  app?: { from: string | null; to: string };
  categories?: boolean;
}
export interface StartupUpdatesObservation {
  status: Pick<
    OnboardingStatus,
    "firstInstalled" | "versionChanged" | "previousVersion" | "currentVersion"
  >;
  version: string;
  categories: readonly Category[];
  formats?: readonly CategoryFormatListItem[];
}

function canonical(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(",")}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
    .join(",")}}`;
}

export function directorySignature(categories: readonly Category[]): string {
  return canonical(
    [...categories]
      .sort((left, right) => left.id - right.id)
      .map((category) => ({ ...category })),
  );
}

export function formatSignature(
  formats: readonly CategoryFormatListItem[],
): string {
  return canonical(
    [...formats]
      .sort((left, right) => left.category.id - right.category.id)
      .map((item) => ({
        id: item.category.id,
        category: {
          name: item.category.name,
          variant: item.category.variant,
          description: item.category.description,
          academicScope: item.category.academicScope,
        },
        createdAt: item.createdAt,
        directoryUpdatedAt: item.directoryUpdatedAt,
        current: item.current
          ? {
              identity: item.current.identity,
              bundled: item.current.bundled,
            }
          : null,
        update: item.update
          ? {
              categoryId: item.update.categoryId,
              resourceVersion: item.update.resourceVersion,
              digest: item.update.digest,
              minDesktopVersion: item.update.minDesktopVersion,
            }
          : null,
      })),
  );
}

function cleanSnapshot(snapshot: StartupSnapshot): StartupSnapshot {
  return {
    ...(snapshot.appVersion !== undefined && { appVersion: snapshot.appVersion }),
    ...(snapshot.directory !== undefined && { directory: snapshot.directory }),
    ...(snapshot.formats !== undefined && { formats: snapshot.formats }),
  };
}

function validSnapshot(value: unknown): StartupSnapshot | undefined {
  if (!value || typeof value !== "object") return undefined;
  const snapshot = value as Record<string, unknown>;
  const appVersion =
    typeof snapshot.appVersion === "string" ? snapshot.appVersion : undefined;
  const directory =
    typeof snapshot.directory === "string" ? snapshot.directory : undefined;
  const formats =
    typeof snapshot.formats === "string" ? snapshot.formats : undefined;
  if (appVersion === undefined && directory === undefined && formats === undefined) {
    return undefined;
  }
  return { appVersion, directory, formats };
}

function validPending(value: unknown): StartupPending | undefined {
  if (!value || typeof value !== "object") return undefined;
  const pending = value as Record<string, unknown>;
  const snapshot = validSnapshot(pending.snapshot);
  if (!snapshot) return undefined;
  let app: StartupPending["app"];
  if (pending.app && typeof pending.app === "object") {
    const candidate = pending.app as Record<string, unknown>;
    if (
      typeof candidate.to === "string" &&
      (candidate.from === null || typeof candidate.from === "string")
    ) {
      app = { from: candidate.from, to: candidate.to };
    }
  }
  const categories = pending.categories === true;
  if (!app && !categories) return undefined;
  return { ...(app && { app }), categories, snapshot };
}

function readRecord(store: StartupUpdatesStorage): StartupUpdatesRecord | undefined {
  const raw = store.get();
  if (!raw || typeof raw !== "object") return undefined;
  const record = raw as Record<string, unknown>;
  if (record.schema !== 1) return undefined;
  const acknowledged = validSnapshot(record.acknowledged);
  const pending = validPending(record.pending);
  if (!acknowledged && !pending) return undefined;
  return {
    schema: 1,
    ...(acknowledged && { acknowledged }),
    ...(pending && { pending }),
  };
}

export class StartupUpdates {
  constructor(private readonly store: StartupUpdatesStorage) {}

  private read(): StartupUpdatesRecord {
    return readRecord(this.store) ?? { schema: 1 };
  }

  private write(record: StartupUpdatesRecord): void {
    this.store.set(record);
  }

  status(): StartupUpdatesStatus {
    const pending = this.read().pending;
    return pending
      ? {
          pending: true,
          ...(pending.app && {
            app: { from: pending.app.from, to: pending.app.to },
          }),
          ...(pending.categories && { categories: true }),
        }
      : { pending: false };
  }

  observe(input: StartupUpdatesObservation): StartupUpdatesStatus {
    if (!input.categories.length) return this.status();
    const directory = directorySignature(input.categories);
    const formats = input.formats ? formatSignature(input.formats) : undefined;
    const record = this.read();

    if (input.status.firstInstalled) {
      const acknowledged = cleanSnapshot({
        appVersion: input.version,
        directory,
        ...(formats !== undefined && { formats }),
      });
      this.write({ schema: 1, acknowledged });
      return { pending: false };
    }

    const previous = record.acknowledged;
    const legacy = !previous;
    const appChanged = previous?.appVersion !== undefined
      ? previous.appVersion !== input.version
      : input.status.versionChanged ||
        (input.status.previousVersion !== null &&
          input.status.previousVersion !== input.version);
    const directoryChanged =
      previous?.directory !== undefined && previous.directory !== directory;
    const formatsChanged =
      previous?.formats !== undefined &&
      formats !== undefined &&
      previous.formats !== formats;

    let acknowledged: StartupSnapshot = previous
      ? { ...previous }
      : {
          appVersion: input.version,
          directory,
          ...(formats !== undefined && { formats }),
        };
    if (previous) {
      if (acknowledged.appVersion === undefined) {
        acknowledged.appVersion = input.version;
      }
      if (acknowledged.directory === undefined) {
        acknowledged.directory = directory;
      }
      if (acknowledged.formats === undefined && formats !== undefined) {
        acknowledged.formats = formats;
      }
    }

    let pending = record.pending;
    if (legacy || appChanged || directoryChanged || formatsChanged) {
      const detectedApp = appChanged
        ? {
            from:
              pending?.app?.from ??
              previous?.appVersion ??
              input.status.previousVersion ??
              null,
            to: input.version,
          }
        : undefined;
      const detectedCategories = directoryChanged || formatsChanged;
      if (detectedApp || detectedCategories) {
        pending = {
          ...(detectedApp ?? pending?.app
            ? { app: detectedApp ?? pending!.app }
            : {}),
          categories: Boolean(detectedCategories || pending?.categories),
          snapshot: cleanSnapshot({
            appVersion: input.version,
            directory,
            formats: formats ?? pending?.snapshot.formats ?? acknowledged.formats,
          }),
        };
      }
    }

    const next: StartupUpdatesRecord = {
      schema: 1,
      acknowledged: cleanSnapshot(acknowledged),
      ...(pending && { pending }),
    };
    this.write(next);
    return this.statusFrom(pending);
  }

  acknowledge(): StartupUpdatesStatus {
    const record = this.read();
    if (!record.pending) return { pending: false };
    const next: StartupUpdatesRecord = {
      schema: 1,
      acknowledged: cleanSnapshot(record.pending.snapshot),
    };
    this.write(next);
    return { pending: false };
  }

  private statusFrom(pending?: StartupPending): StartupUpdatesStatus {
    return pending
      ? {
          pending: true,
          ...(pending.app && {
            app: { from: pending.app.from, to: pending.app.to },
          }),
          ...(pending.categories && { categories: true }),
        }
      : { pending: false };
  }
}
