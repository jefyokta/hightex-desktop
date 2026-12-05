# Preparing HighTex 1.9.0

The 1.9.0 scope is frozen around the document/recovery fixes, rendered document
comparison, revision workflows, clearer save/export UI and development tooling
listed in [CHANGELOG](../../CHANGELOG.md). Milestone labels, sample-document
training, paginated comparison, additional study programs and guideline-specific
requirements remain follow-up work. Performance/retention work retains its
existing deferred scope.

## Version and release owner

Source remains at 1.8.1 until the release operation. Local macOS test artifacts use
an `extraMetadata` version override (`1.9.0-rc.2`), so they do not advance the source
version. `bun create-release.ts --minor` calculates 1.9.0 from 1.8.1 and performs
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
| Type checking | Local final type-check passed for rc.2. Validate the final committed revision in CI.                                                                                                                                                                                                                                |
| Unit tests    | The preparation run had 925 passes and four failures: three stale recovery-name expectations and one denied local port bind. Updated recovery tests passed 42/42; the isolated loopback retry passed with local-listen permission. This is not a claim of a single final 929-test pass.                             |
| Dependencies  | Commit the approved Bun lockfile snapshot. Test/release jobs pin Bun 1.3.14 and use frozen installs. A temporary manifest/lockfile check passed with that runtime; it did not reinstall normal workspace dependencies.                                                                                              |
| macOS ARM64   | Local rc.2 bundle smoke passed startup, import/edit/save, guarded reopen, process restart, dated recovery and native PDF fixture export. DMG/ZIP integrity and ad-hoc signature verification passed.                                                                                                                |
| PDF scope     | The fixture retained source/archive bytes and selectable text. Earlier rc.1 layout-pending timeouts remain unexplained; a later ready diagnostic and rc.2 pass do not establish a fix. Full page-break/content-extent/corpus acceptance remains open. The replacement stays experimental and legacy remains intact. |
| UI            | Scoped browser checks cover title/usage confirmation, modal lock/cancel, expected source/details actions, unexpected error causes and word highlights. Final-owner evidence is five groups plus two focused presentation groups, not a full final default browser run. User acceptance remains open.                |
| Distribution  | Real installation/upgrade, OS deep links, updater and the chosen macOS signing/notarization flow remain to be verified. Local packages are ad-hoc test artifacts.                                                                                                                                                   |
| Platforms     | macOS Intel, Windows and Linux packages have not been verified by this work. The existing release workflow builds all three OS families; review that matrix before triggering a release limited to one platform.                                                                                                    |
| Hosted CI     | Workflow definitions are prepared; local results do not establish a hosted run on the final commits.                                                                                                                                                                                                                |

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
