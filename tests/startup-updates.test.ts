import { describe, expect, test } from "bun:test";
import {
  StartupUpdates,
  directorySignature,
  formatSignature,
  type StartupUpdatesObservation,
} from "../electron/utilities/startup-updates";

function category(id: number, name = `Category ${id}`): Category {
  return {
    id,
    name,
    variant: "thesis",
    description: "",
    academicScope: {
      slug: "thesis",
      institution: "University",
      studyProgram: "Informatics",
    },
    chapters: [],
  };
}

function formatItem(
  id: number,
  name: string,
  digest: string,
): CategoryFormatListItem {
  const { variant, description, academicScope } = category(id, name);
  return {
    category: { id, name, variant, description, academicScope },
    current: {
      identity: { categoryId: id, resourceVersion: "1", digest },
      bundled: true,
    },
  };
}

function status(overrides: Partial<OnboardingStatus> = {}): OnboardingStatus {
  return {
    time: "2026-12-15T00:00:00.000Z",
    firstInstalled: false,
    installedVersion: "1.0.0",
    currentVersion: "1.0.0",
    previousVersion: null,
    versionChanged: false,
    seenGuides: {},
    ...overrides,
  };
}

function fixture(initial: unknown = undefined) {
  let value = initial;
  const store = {
    get: () => value,
    set: (next: unknown) => {
      value = next;
    },
  };
  const updates = new StartupUpdates(
    {
      get: () => store.get(),
      set: (next) => store.set(next),
    },
  );
  return { updates, store };
}

function observe(
  updates: StartupUpdates,
  overrides: Partial<StartupUpdatesObservation> = {},
) {
  return updates.observe({
    status: status(),
    version: "1.0.0",
    categories: [category(1)],
    ...overrides,
  });
}

describe("startup updates", () => {
  test("fresh install initializes baseline without pending updates", () => {
    const app = fixture();
    const result = observe(app.updates, {
      status: status({ firstInstalled: true }),
    });
    expect(result.pending).toBe(false);
    expect(app.updates.status()).toEqual({ pending: false });
  });

  test("app version change stays pending until acknowledgement", () => {
    const app = fixture();
    observe(app.updates);
    const changed = observe(app.updates, {
      status: status({
        previousVersion: "1.0.0",
        currentVersion: "1.1.0",
        versionChanged: true,
      }),
      version: "1.1.0",
    });
    expect(changed).toEqual({
      pending: true,
      app: { from: "1.0.0", to: "1.1.0" },
    });
    expect(app.updates.status().pending).toBe(true);
    expect(app.updates.acknowledge()).toEqual({ pending: false });
    expect(app.updates.status()).toEqual({ pending: false });
  });

  test("directory changes are canonical regardless of category ordering", () => {
    const app = fixture();
    observe(app.updates, {
      categories: [category(1), category(2)],
    });
    const first = observe(app.updates, {
      categories: [category(2), category(1)],
    });
    expect(first.pending).toBe(false);
    const changed = observe(app.updates, {
      categories: [category(1), category(2, "New name")],
    });
    expect(changed).toEqual({ pending: true, categories: true });
  });

  test("missing format results do not alter or falsely change baseline", () => {
    const app = fixture();
    observe(app.updates);
    expect(observe(app.updates, { formats: undefined }).pending).toBe(false);
  });

  test("canonical directory and format signatures ignore ordering", () => {
    const categories = [category(2), category(1)];
    expect(directorySignature(categories)).toBe(
      directorySignature([...categories].reverse()),
    );

    const formats: CategoryFormatListItem[] = [
      formatItem(2, "Two", "b"),
      formatItem(1, "One", "a"),
    ];
    expect(formatSignature(formats)).toBe(formatSignature([...formats].reverse()));
  });

  test("legacy missing baseline suppresses category false positives", () => {
    const app = fixture({
      schema: 1,
    });
    expect(
      observe(app.updates, {
        status: status({
          previousVersion: null,
          currentVersion: "1.0.0",
          versionChanged: false,
        }),
      }),
    ).toEqual({ pending: false });
  });

  test("failed acknowledgement reports storage failure", () => {
    const app = fixture();
    observe(app.updates);
    observe(app.updates, {
      status: status({
        previousVersion: "1.0.0",
        currentVersion: "1.1.0",
        versionChanged: true,
      }),
      version: "1.1.0",
    });
    app.store.set = () => {
      throw new Error("disk full");
    };
    expect(() => app.updates.acknowledge()).toThrow("disk full");
  });

  test("failed storage reads do not become an empty update status", () => {
    const app = fixture();
    app.store.get = () => {
      throw new Error("storage unavailable");
    };
    expect(() => app.updates.status()).toThrow("storage unavailable");
  });

  test("failed observation writes do not report a successful empty status", () => {
    const app = fixture();
    app.store.set = () => {
      throw new Error("disk full");
    };
    expect(() => observe(app.updates)).toThrow("disk full");
  });
});
