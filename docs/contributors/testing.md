# Testing and Verification

Use focused tests while developing, then run the checks that cover the changed
behavior. CI currently type-checks the project and runs the Bun test suite;
lint and platform-specific checks should also be run when relevant to the
change.

These are general contributor commands, not permission to override local user
instructions. Respect session restrictions on routine typechecks, lint/format,
packaging and publishing. Start with the direct checks for the changed behavior;
do not rerun native/corpus suites for a small unrelated change. The setup and
prerequisites are in [Local development](../../CONTRIBUTING.md#local-development);
the contributor index links the feature owners.

## Core checks

```sh
bunx tsc --noEmit
bun test
bun run lint
```

`bun test` runs the unit suite under `tests/`, as configured in `bunfig.toml`.
It does not require an HTTP server or Electron windows. Private experiments under
`planning.local/` are outside this suite. For quicker iteration, pass specific files:

```sh
bun test tests/ui-guides.test.ts tests/locales.test.ts
```

Use `bunx prettier --check <paths...>` for the files changed. Avoid formatting
the entire repository as part of an unrelated change.

The desktop test workflow pins Bun 1.3.14 and installs with `--frozen-lockfile`;
its existing type-check/unit steps remain. The companion server's
`.github/workflows/workflow-contracts.yml` uses PHP 8.5, Bun 1.4.3, locked installs
and SQLite memory/cache/mail isolation for the focused sync-error, demo-seeder,
web-revision and web-client tests added with this candidate. It does not build,
deploy, publish, download Chrome or run a migration on an application database.
These are workflow definitions; local checks are not a successful hosted CI run.

## Pick tests by behavior

| Change                                | Useful starting points                                                                                                                                                                                                                                                     |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Renderer localization                 | `tests/locales.test.ts`                                                                                                                                                                                                                                                    |
| Editor persistence and close behavior | `tests/editor-persistence.test.ts`, `tests/editor-save.test.ts`, `tests/editor-close-guard.test.ts`                                                                                                                                                                        |
| Import/export and document drafts     | `tests/document-drafts.test.ts`, `tests/editor-export-flush.test.ts`, `tests/content-fingerprint.test.ts`                                                                                                                                                                  |
| PDF generation                        | `tests/pdf-generation.test.ts`, `tests/editor-export-flush.test.ts`; choose native layout scope from [editor pagination](./editor-pagination.md), separately from unit checks                                                                                              |
| HXC source preview                    | `tests/category-source.test.ts`, `tests/category-preview-input.test.ts`, `tests/hxc-cli.test.ts`, `tests/cli-service-category-preview.test.ts`, `tests/vscode-hxc.test.ts`; manual `bun run hxc:dev` needs a Desktop executable and sample document, and the VS Code extension needs an Extension Development Host |
| Workspace behavior                    | `tests/workspaces.test.ts`, `tests/lecturer-workspace-access.test.ts`                                                                                                                                                                                                      |
| Guided tours                          | `tests/ui-guides.test.ts`, `tests/first-installed.test.ts`                                                                                                                                                                                                                 |
| Cloud flows                           | Relevant `cloud-*`, `account-*`, or `session-*` tests; `bun run test:integration:workflow` exercises real HTTP with temporary Laravel data                                                                                                                                 |
| Updater                               | `bun run test:integration:updater` runs the existing isolated updater simulation; keep packaging/distribution checks separate                                                                                                                                              |
| Shared document comparator            | `tests/comparison-entries.test.ts`, `tests/comparison-change-navigation.test.ts`; [native comparison fixtures](#document-comparison) cover rendered branch/submission callers                                                                                              |
| Development doctor                    | `bun test tests/dev-doctor-probes.test.ts` for opt-in/native-result handling and argument validation                                                                                                                                                                       |
| Combined development launcher         | `bun test tests/dev-stack.test.ts` needs only desktop; `bun run test:integration:dev-stack-config` checks paired source configs; `bun run test:integration:dev-stack` checks temporary process shutdown                                                                    |
| Continue local writing                | `bun test tests/recent-documents.test.ts`, then `bun run test:integration:continue-writing` for actual local dashboard/IndexedDB with fixture IPC                                                                                                                          |
| Student next action                   | Server `tests/Feature/StudentNextWorkTest.php` with isolated SQLite; `bun run test:integration:student-next-work` checks actual web pages                                                                                                                                  |
| Advisor desktop revision work         | `bun test tests/advisor-revision-work.test.ts`; server `tests/Feature/AdvisorDesktopWorkTest.php` with isolated SQLite; `bun run test:integration:advisor-desktop-work` checks list → Review → revisions with fixture IPC/HTTP/preview                                     |
| Student desktop revision work         | `bun test tests/student-revision-work.test.ts`; server `tests/Feature/StudentDesktopWorkTest.php` with isolated SQLite; `bun run test:integration:student-desktop-work` checks dashboard → revisions → return, offline and scope changes                                   |
| Last chapter and recovery branch time | `bun test tests/chapter-resume.test.ts tests/recovery-branch-time.test.ts`; native opt-in command in [editor persistence](./editor-persistence.md#reading-position-and-recovery-branches)                                                                                  |
| Local changes since submission        | `bun test tests/local-submission-history.test.ts`; `bun run test:integration:local-submission-changes` checks the dashboard menu and shared comparator with scoped IPC fixtures                                                                                            |
| Optional submission document check    | `bun test tests/submission-document-check.test.ts`; `bun run test:integration:submission-document-check` checks actual StudentSubmission and scanner Worker with read-only IPC fixtures                                                                                    |
| Submission resource/revision findings | `bun test tests/submission-readiness-findings.test.ts tests/editor-finding-target.test.ts`; `bun run test:integration:submission-readiness` selects only the new resource/revision/navigation cases                                                                        |
| Corrupt images, links and fonts       | `bun test tests/submission-resource-check.test.ts`; `bun run test:integration:submission-resources` selects only native decoding/font loading, links, cleanup and cancellation in the actual submission UI                                                                 |
| Finding navigation lifecycle          | `bun test tests/diagnostic-navigation-cancellation.test.ts`; `bun run test:integration:editor-finding-cancellation` checks interrupted/out-of-order checks and report classification; `bun run test:integration:editor-finding-transport` checks the native delivery chain |

This table is a starting point, not a guarantee of complete coverage. Search
for tests around the changed service, contract, and failure cases before
choosing a final verification set.

For a verification record, capture the exact command, source revision plus dirty
file hashes, runtime/platform, result, fixture scope, artifact paths and unverified
areas. Distinguish a failed reproduction, a fixture-host failure and the later
passing scope. Historical evidence is retained with its original source/scope;
do not relabel it as a final-revision full-suite run. Local candidate evidence
belongs under ignored `planning.local/`; public notes describe contracts and
repeatable commands. Recording a result does not authorize a prohibited check.

## Integration tests

The default desktop unit suite must work without a sibling server checkout.
Keep cross-checkout configuration reads under explicit integration entry points.
`bun run test:integration:dev-stack-config` loads the paired Vite source configs
with inert plugin dependencies and checks their six host/port/strict settings;
it starts no server or application. A standalone-copy reproduction caught the
previous placement of this check in `dev-stack.test.ts`; that unit now uses only
temporary manifests and the desktop checkout.

`bun run test:integration:dev-stack` reads the companion's actual Composer
`concurrently` flags, substitutes temporary Node services, and runs the actual
outer launcher/library and inner CLI. It checks desktop/server failure, clean
exit and Ctrl+C, including a surviving queue descendant and release of ephemeral
loopback ports. It starts no Electron GUI, Laravel application, real worker or
database, and does not verify clean-machine setup. Run it sequentially with other
native fixtures. `dev:stack --plan` is a separate read-only preview, not a smoke run.

### Document comparison

Choose only the changed behavior; these commands are alternatives, not a routine
batch. From the desktop checkout on a POSIX host:

```sh
bun test tests/comparison-inline.test.ts
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/branch-comparison.cjs --simple-comparison-only
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/branch-comparison.cjs --change-navigation-only
```

The unit tests cover word ranges, formatting, nested content, paragraph splits
and ambiguous matches. Both Electron fixtures use temporary archive/IndexedDB
data and the shared dialog. The first checks rendered words, objects and scrolling
in the branch and submission UI. The second checks paired passage navigation.
Submission transport is a fixture, not
deployed-server connectivity. Run native scenarios sequentially. These are not
PDF equivalence, packaged startup or user-acceptance checks.

### Finding navigation

For exact submission-finding selection in the actual editor, run separately:

```sh
bun run test:integration:editor-submission-findings
```

This opt-in Electron mode uses temporary IndexedDB/profile data and runs only the
finding-navigation cases, including ID-less source, repeated requests and stale
chapter hashes. It does not run historical pagination scenarios or export a PDF.
The renderer page is mounted directly; main-process target delivery has a focused
host-isolated unit, while packaged preload/App delivery remains a platform check.
Run this after the submission-readiness browser fixture, never concurrently with
another native/browser fixture. Both modes leave source unchanged before their
explicit fixture edits and use no production account or submission writes.

The additional finding-cancellation mode selects only new lifecycle scenarios:
a held source hash, user wheel intent, a newer request finishing first, and an
unexpected hash error classified as ShouldReport with its original cause. It
verifies no automatic report submission. The separate finding-transport fixture
uses the actual preload, IPC wrapper/handler, EditorWindow and the unchanged
EditorWindowRoutes declaration extracted from App. It checks creation/reuse,
restore, invalid routes, queued delivery before subscription, recreation and
delivery during a held initial HTML load. Layout/screen, application startup and
workspace profile are fixture hosts, so this does not certify the packaged app
or workspace-origin authorization. Run both native fixtures sequentially.

### Development and network probes

The doctor port probe has its own small opt-in check:

```sh
bun tests/integration/dev-doctor-ports.integration.ts
```

It opens temporary IPv4 loopback listeners to check occupied/free states and
cleanup. It is separate from offline unit discovery. To check the installed native
module directly, use `bun run dev:doctor --native`: Electron runs in Node mode with
in-memory SQLite, without application startup, a disk database or a build.
Native-runtime failure reports do not establish an ABI mismatch unless that was
actually diagnosed. See [local setup](../../CONTRIBUTING.md#local-development)
for the optional port and HTTP health flags. Run native probes sequentially.

Tests that open a server or access host services belong under `tests/integration/`
and run explicitly. Bun integration files use `.integration.ts`, which default
unit-test discovery does not select. The updater HTTP/download simulation uses
only a temporary local server and fixture files:

```sh
bun run test:integration:updater
```

The updater command requires permission to listen on localhost. Its result is
reported separately from the unit suite; it never contacts the production
update server.

`bun run test:integration:workflow` starts its own temporary Laravel server and
checks the actual desktop cloud/submission/guidance clients over HTTP. It needs
the sibling server dependencies, creates its own database/storage, and never
connects to the configured application server. See [workflow contracts](./workflow-contracts.md)
for prerequisites, the verified scenarios and the limits of that proof. It also
requires permission to listen on localhost and runs separately from unit tests.

`bun run test:integration:workflow-web` checks real Laravel sessions and the
submission web pages in a private Chrome profile. `bun run
test:integration:document-versions` checks the actual summary component using
native IndexedDB and fixture IPC. Run browser/native fixtures sequentially.
Both require an already-installed Chrome and the sibling server's Puppeteer;
the web workflow also requires its Vite dependencies. Use `--help` for overrides.
These fixtures serve developer transforms, not an application/installer build.
See [workflow contracts](./workflow-contracts.md) and
[document versions](./document-versions.md) for their boundaries.

### Electron fixtures

Scripts in `tests/integration/` can create windows, temporary application data,
local servers, or real SQLite databases. Read a script's header and setup before
running it; some tests require an explicit opt-in flag or a dedicated empty
test account. Use only fixture data and never point a test at a user's normal
HighTex data directory.

Many UI fixtures run Electron directly. In environments where
`ELECTRON_RUN_AS_NODE` is set, invoke them with:

```sh
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/<test>.cjs
```

Run UI fixtures sequentially unless their instructions explicitly isolate
resources. Each test process may use fixed ports or shared Electron resources.
For network tests, use a local test server or a specifically provisioned test
account; do not place credentials or tokens in test output.

### Local macOS candidate

After an authorized local macOS build, point the opt-in smoke runner at the
explicit ARM64 candidate bundle. It requires a semantic `X.Y.Z-rc.N` bundle
version and the compiled Vite main entry; it fails before startup if those assumptions change.

```sh
HIGHTEX_MODE=production bun scripts/create-category-snapshot.ts .installer-categories.local
CSC_IDENTITY_AUTO_DISCOVERY=false bun run build:mac -- --config.extraMetadata.version=1.11.0-rc.1 --config.directories.output=release/1.11.0-rc.1-local
bun run test:integration:macos-candidate --app release/1.11.0-rc.1-local/mac-arm64/HighTex.app
bun run test:integration:macos-candidate --app release/1.11.0-rc.1-local/mac-arm64/HighTex.app --pdf
```

Run these sequentially. The first command checks packaged startup/preload, a real
fixture archive import, browser input/save, guarded close/reopen, process restart,
and one dated recovery branch after destroying an autosaved editor window. This
is a simulated editor-window loss, not an operating-system crash test. The second
command checks only packaged native PDF export, readable/selectable fixture text,
and unchanged stored source/archive bytes; it requires `pdftotext` on PATH. It
does not prove editor/PDF page-break or coordinate equivalence across the corpus.

The runner pauses the packaged main invocation before workspace initialization
and sets temporary user/session/log/crash/download paths. It blocks external
HTTP/fetch traffic, substitutes save/message dialogs, and suppresses OS protocol
registration. It retains fixture reports/screenshots under the printed temporary
directory. It does not build, install, sign, publish, use a production account,
exercise the real OS dialogs/deep links, or validate updater/Gatekeeper acceptance.
Inspect screenshots separately; DOM assertions do not prove visual acceptance.

`--diagnose` records five cold-editor readiness samples (frames, fonts, visibility,
pagination and numbering state) without exporting, changing source or asserting
readiness. Use it to investigate a concrete failure; a later ready sample does
not explain or repair an earlier timeout.

### Document actions and export presentation

```sh
bun test tests/comparison-inline.test.ts
bun run test:integration:todo-ux
bun run test:integration:todo-ux --presentation
```

The UI fixture uses actual components/hooks, the export provider and native
IndexedDB in a temporary Chrome profile. It checks target titles, reference
confirmation and usage races, modal cancellation/editability, expected source
actions, unexpected-report causes, the background indicator and word highlights.
`--presentation` selects only the indicator/comparator checks. Document capture
and native PDF IPC are controlled fixture boundaries, so this is not evidence
of PDF geometry or native print success. It requires the same installed Chrome
and companion Puppeteer as the other desktop browser fixtures; run sequentially.

## Manual verification

For user-visible changes, exercise the affected path in the development
application with a sample document. Check relevant initial, empty, loading,
error, retry, and successful states. For persistence or migrations, verify
existing data remains intact after restart and that failure/retry does not
duplicate or silently discard data.

For an HXC preview-tool change, run `bun run hxc:validate` against a fixture
source folder and, when a Desktop executable is available, `bun run hxc:dev`
against a sample document. Confirm that the PDF is written, edits re-render,
and invalid edits keep the last PDF while showing the error. Unit tests cover
validation, CLI argument handling, watching, and the result handoff; they do not
establish the native Electron render or visual layout.

For the workspace-local VS Code extension, run `bun test tests/vscode-hxc.test.ts`
for its helpers, then launch `bun run hxc:vscode` and exercise **Validate Source**,
**Start Live Preview**, **Stop Live Preview**, and **Open Latest Preview** on a
folder without a manifest and on an archive. Confirm diagnostics, output
streaming, status bar state, preview replacement and recovery from an invalid
edit. Check **Generate PDF** and `hightexHxc.previewMode = pdf` separately.

Run the following isolated checks sequentially. The Electron fixture uses a
sample database and routes CLI requests locally. It compares page maps and text
rectangles with the print host, exercises per-page native printing and checks
the manual compile request. The VS Code fixture opens the saved sample frame
in a real webview and reopens it after an error. These checks omit system URL
registration, the document picker and final PDF assembly.

```sh
workdir="$(mktemp -d)"
export HXC_FIXTURE_OUTPUT="$workdir/frame.json"
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/hxc-live-preview.cjs
code --user-data-dir="$workdir/user" --extensions-dir="$workdir/extensions" \
  --extensionDevelopmentPath="$PWD/tooling/vscode-hxc" \
  --extensionTestsPath="$PWD/tests/integration/hxc-vscode.cjs"
```

Document the exact commands and manual scenarios you ran. Report failures and
environment limitations accurately; a successful unit test does not establish
that a platform-specific Electron flow or visual layout was verified.
