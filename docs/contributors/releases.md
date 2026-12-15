# Preparing HighTex 1.11.0

The 1.11.0 candidate includes the category-format catalog/document integration,
desktop UI updates, startup update notices, and the unreleased changes listed in
[CHANGELOG](../../CHANGELOG.md). The replacement PDF path remains experimental;
the legacy path stays intact. Performance/retention work retains its existing
deferred scope.

## Version and release owner

Source remains at 1.10.0 until the release operation. Local macOS test artifacts use
an `extraMetadata` version override (`1.11.0-rc.1`), so they do not advance the source
version. `bun create-release.ts --minor` calculates 1.11.0 from 1.10.0 and performs
the owning version commit, annotated tag and push. It also fetches and may merge
the current branch into main. Run it only when those release actions are intended;
it is not a build or preview command. Manually advancing the version beforehand
would make `--minor` select a different release.

Local commits and release preparation do not publish anything. Check the final
revision, source version, tag destination and working tree before a release
operation. Preserve unrelated local edits; do not reset or stash them silently.
Assistant plans, local evidence, generated artifacts and instruction files stay
local. The generated category backup is rebuilt by the existing release workflow.

## Verification before distribution

| Check         | Current evidence and remaining work                                                                                                                                                                                                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type checking | `bun run build:mac` completed its `tsc` step on the current candidate. Recheck the final committed revision in hosted CI.                                                                                                                                                                                           |
| Unit tests    | `bun test` passed 977 tests across 157 files on the current working tree before the release-doc and smoke-version updates. The updated packaged smoke runner passed on the rebuilt candidate.                                                                                                                        |
| Dependencies  | With Bun 1.3.14, `bun install --frozen-lockfile --ignore-scripts` passed against the restored lockfile. The lockfile must be committed with the release changes.                                                                                                                                                     |
| Installer data| The configured production API snapshot generated successfully; six HXC packages were validated and included with the offline category directory. This read-only API fetch is not a direct server filesystem-permissions probe.                                                                                      |
| macOS ARM64   | The local 1.11.0-rc.1 ARM64 package built. Isolated packaged startup/edit/save/reopen/recovery and PDF-fixture smoke tests passed; the core editor/recovery/PDF screenshots were inspected. These are fixture checks, not broad UI acceptance.                                                                       |
| PDF scope     | The fixture retained source/archive bytes and selectable text. Full page-break/content-extent/corpus acceptance remains open. The replacement stays experimental and legacy remains intact.                                                                                                                          |
| UI            | Packaged screenshots cover core editor, recovery and PDF states. Manual acceptance of the changed library, splash, category and other UI surfaces remains open.                                                                                                                                                       |
| Distribution  | No valid Developer ID Application identity was available; the local package is unsigned/ad-hoc test output. Signing/notarization, installation/upgrade, OS deep links and updater remain unverified.                                                                                                               |
| Platforms     | Only macOS ARM64 was built locally. macOS Intel, Windows and Linux remain unverified; the existing release workflow builds all three OS families.                                                                                                                                                                   |
| Hosted CI     | Workflow definitions are prepared; local results do not establish a hosted run on the final commits.                                                                                                                                                                                                                |

Build output also reports CSS nesting target warnings, a large renderer chunk,
and a mixed static/dynamic import for the experimental PDF service. The build
completes, but these warnings remain visible for follow-up rather than being
treated as release validation.

Use [testing](./testing.md) for the owning commands and fixture boundaries. Do not
rerun unrelated historical native suites or turn layout test oracles into
production gates to close a release checklist.

## Companion server and rollback

The companion changes provide web revision source/review, scoped draft recovery,
actionable advisor/student dashboards and public sync diagnostic IDs. Deploy the
matching server and web assets before depending on those additions. Verify the
existing `2026_11_22_100000_create_guidance_revisions_tables.php` migration through
the deployment process; local preparation does not migrate production data.

Desktop work metadata is opt-in and retains older-server fallbacks. The client
accepts sync errors without diagnostic IDs. Saved files, local storage, cloud
versions and immutable submissions keep their separate identities.

Back up server database/storage and submission archives before an upgrade. Restore
code/assets consistently when rolling back; preserve revision tables/events,
authored files and recovery branches. Do not roll back by deleting user history.
Check real upgrade/rollback behavior in the intended environment before public
distribution. See [workflow contracts](./workflow-contracts.md) and
[guidance revisions](./guidance-revisions.md) for the compatibility boundaries.
