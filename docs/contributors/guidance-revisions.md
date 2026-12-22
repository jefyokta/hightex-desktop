# Guidance revisions and submission comparison

The desktop keeps authored drafts in workspace IndexedDB. Submission review reads
immutable server snapshots; it never imports a student's submission into the
reviewer's document library.

## Review phases and B2

The assigned reviewer starts the review before writing. During `on_review`,
general comments are visible to the student as soon as saved. Only
`can_create` permits new instructions. Management of existing threads and
student progress use independent capabilities and continue after completion.

When the API advertises `supports_range`, the desktop maps text selections
to UTF-16 offsets in source text leaves. The server checks both endpoints
and the quote against the archived chapter. The preview paints CSS highlights
without changing the document or the printed output. Unmapped content retains
the existing block picker. The editor checks the original snapshot and current
source before navigating to a block. It never transfers an anchor to a new
submission.

Deploy the nullable `submissions.guidance_card` JSON migration before using
the new completion fields. The review transaction saves optional stage,
chapters and summary. Form B2 reads completed reviews from the bound student's
Cloud history, independently of archive retention. Its workspace draft remembers
the automatic or blank choice per stage. Linked documents default to automatic.
Rows are derived at runtime. The preview and print
route measure the same B2 table with loaded fonts and keep the numbered entries
in one PDF per historical advisor and role.

## Revision ownership

`shared/guidance-contract.ts` defines revision requests, source anchors, status,
events and the preload API. `GuidanceClient` checks the session and decodes remote
responses. `guidance-service.ts` supplies the existing authenticated transport;
the `hightex:guidance:*` IPC channels expose list/create/update.

The server's `GuidanceRevisions` service owns authorization, transitions and the
transaction. It uses the existing submission policy and active recipient resolver.
Revisions retain their submission and reviewer identity. Each anchor stores the
snapshot SHA-256, chapter, node path, optional authored ID and quoted source.
Creating a revision requires the original snapshot to remain available and match
that hash. Retention removes archives, not revision records or events.

- The assigned active reviewer creates instructions, resolves and reopens requests.
- The document author marks progress or readiness; readiness does not resolve a
  revision or complete the submission review.
- Both may reply while their assignment permits it. Other recipients cannot access
  a review simply because they supervise the same student.
- Writes carry a UUID and expected revision version. Repeated request identities
  reconcile with the same operation; conflicting versions return HTTP 409.

`useGuidanceRevisions` owns one target's requests and pending write identity.
`RevisionDraftStore` keeps desktop instruction text, selected source, replies and
unconfirmed request payloads in local browser storage, scoped by server URL,
account, document and submission. It stores no session credential/nonce. Restoring
uses the current authenticated context; a re-login to the same account retains
the request identity while supplying the current session to IPC.

Opening or refreshing reads server revisions before offering an explicit retry.
No pending operation is sent automatically. Failed listing keeps the attempt
locked; a changed version or lost permission ends that stale attempt and retains
its text. Acknowledgement must match actor and payload, and clears only the
matching instruction/reply. Newer edits and other replies remain intact.

Draft edits save synchronously. A write saves its identity before calling IPC;
if local storage fails, it sends nothing and keeps edits in memory with a visible
message. Refresh retries storage. An unreadable record remains untouched. Closing
while storage is unavailable cannot guarantee recovery of unsaved in-memory edits.
Drafts remain on that device/profile; they are not cloud-synchronized or encrypted
separately from the browser profile. Range anchors reuse the existing revision JSON field.

Authorization/session errors use the review page's existing access handler.
Its user/workspace/online lifecycle unmounts review content on account changes,
logout or offline transitions. Target changes isolate operations; late responses
cannot replace another target's visible state. Stored drafts confer no server
permission and are retained for the same account to revisit after re-authentication.
Web revisions use their existing `WebGuidanceClient` with a browser-local draft
store, isolated by origin/account/document/submission. They retain the web wire
contract and current cookie/CSRF/account checks. The detail and review forms share
that owner. See the [web workflow contract](./workflow-contracts.md#cookie-session-web-revisions)
for its dedicated restart/reconciliation fixture.

`revisionLocations` supplies searchable paragraph/caption/figure/table/equation
locations. Source inspection requires the matching original snapshot, path, ID
and quote. It does not silently attach an old request to a changed draft. There
is no automatic migration of review anchors to a later submission.

## Optional document check before submission

The existing readiness area offers **Check document** once a linked local
document and recipient are selected. It does not run automatically or add scanner
findings to submission blockers. The existing prepare/submit workflow remains the
authority for a send; no checked result is reused as an uploaded artifact.

`SubmissionDocumentCheck` observes the document before capture, uses
`exportCloudArtifact` to read current server-owned academic fields, verifies the
portable snapshot with `readSnapshot`, and passes its context to the existing
`useScan` Worker lifecycle. `createArchiveScanSnapshot` derives category chapter
labels/order without warming or activating an editor. `scannerNodes` is shared
with live-editor scans, including inline-atom masking. It does not persist the
academic response or alter authored content.

`shared/submission-document.ts` owns the existing title/name/student-number/content
requirements used by the main workflow, renderer preparation and optional check.
The scanner's punctuation and unreferenced-figure findings remain advisory. A
completed result records the exact archive hash internally; local source/profile/
session/category invalidation marks it stale until another explicit check.
Changing selected document, recipient, cloud version or session resets the check.
Cancel terminates the Worker and ignores a pending capture response. Failed
capture or Worker construction cannot become a clean result.

The UI shows one status and action, with findings behind an optional disclosure.
`submissionContentFindings` reuses the editor's citation, reference, variable,
math and image-resource resolvers. It reports unresolved content and configured
category sections with no written content. Empty configured sections are advisory:
the category schema does not designate academic requirements. Link marks use the
shared `documentLinkHref` policy and the immutable document's authored anchor set,
including cross-chapter destinations. External websites are not contacted to test
their availability. Temporary image URLs are disposed.

The actual submission check enables rendered-resource inspection. Each stored
chapter is inspected sequentially through `ReadOnlyChapter` and its existing image
decoder/fallback handling, then `waitForContentFonts`. The canonical snapshot model,
reference context and image URL owner are shared with the source findings. This
catches corrupt stored and inline image bytes as well as missing IDs. Decoder
findings use canonical source paths, ordered by source position; they do not carry
synthetic node IDs into the live editor. Font-load failures name the chapter, not
an unproven glyph location. A page-styled inert inspection host lives offscreen
only for that chapter and is always removed, including cancellation. This does not
paginate, export, write storage, or replace the active editor.

Font loading uses the platform's normal fallback rules, as the editor does. It is
not a font-embedding audit, a guarantee of exact glyph coverage or a PDF result.
Generated cover/template assets are outside this authored-chapter inspection.

`readSubmissionRevisionWork` reads history for the bound document and selected
recipient using the review session, then lists revisions on those submissions.
Only author-actionable open/in-progress revisions are included. Older or purged
submissions remain eligible; their links open the original submission's revision
panel rather than moving its anchors onto the local draft. A failed read produces
an explicitly incomplete result, never evidence that no revisions remain. These
are explicit, sequential reads using existing endpoints, without polling.

Each document finding opens its chapter through the optional target on existing
`editor.open`. The main process and editor router accept only a relative current-
chapter route for that document. Existing windows receive `application:navigate`;
new windows load the target directly. A fresh request key supports repeated clicks
without remounting the editor. The raw checked chapter hash must still match the
live authored buffer before selection; otherwise the existing stale-result notice
is shown. Each navigation effect owns an abort signal: user wheel/touch/pointer/
keyboard intent and effect cleanup cancel its outstanding hash check. After each
hash wait, the source tree and selection must still match, so an earlier request
cannot replace a newer caret or finding. Cancellation does not show a stale-result
notice. Unexpected failures retain their cause and chapter/plugin/code context
through `paginationReport` and ShouldReport; reports still require user action.
Scanner paths are mapped through `Chapter.sourceContent`'s leading-node
offset only for navigation. Generated presentation headings must not be injected
into the authored-only archive scan, where an empty appendix could become a false
unreferenced-figure finding. Resource findings already use editor presentation paths.

A short note explicitly says academic guidelines have not been checked, including
when the content check has no findings. A clean result describes only this check and does not promise academic acceptance,
export correctness or equivalence to a later server submission. Pedoman-specific
required sections remain a follow-up requiring an actual source of those rules.

The focused UI fixture exercises actual StudentSubmission, real scanner Worker,
archive export/read and native IndexedDB with scoped academic/submission IPC
fixtures. It verifies no automatic read/upload/submit, unchanged source before
fixture edits, findings/stale/recheck, ID/EN390px, recipient reset, capture failure,
Worker construction failure, cancellation and missing captured author fields.
The resources mode checks native image decoding, valid and broken internal links,
a real failing FontFace, source preservation, resource cleanup, repair/recheck and
cancellation during a held decode. The extended mode checks resource/section findings, older revision links, incomplete
reads and retry. The separate native editor mode checks exact selection without
authored node IDs, repeated navigation and stale-source refusal. A focused main-
process unit checks target validation and window reuse. Additional native fixtures
check cancellation/out-of-order hashes and the actual preload/IPC/EditorWindow/App
router transport. The latter extracts the unchanged App router declaration and
uses fixture layout/screen/startup and no workspace profile; it is not full App
startup or a workspace-origin authorization test. See [testing](./testing.md) for
commands. Packaged startup, deployment, other OS and PDF rendering remain separate.

## Student desktop work

The renderer's existing submission-list IPC requests the opt-in summary through
`SubmissionClient.list(true)`; its IPC payload is unchanged. The student response
adds `student_revision_work` only for opt-in reads: a document/submission pair,
or null after checking. The API reuses `GuidanceRevisions::nextStudentWork`, as
the web dashboard does: active matching recipient, in-progress before open.
Ready/resolved instructions and assignment setup do not become author tasks here.
The client validates the target against the returned recipient history. Older
servers may omit it; default HTTP listings retain their previous shape.

`SubmissionOverviewProvider` owns the authenticated result and a fresh read when
returning to the document dashboard. `Dashboard` supplies one optional primary
action to the existing document list. Work on revisions opens the existing
`Review` revision panel; local document rows remain usable. While checking, offline,
on failure or without metadata, the existing Continue writing action remains.
The local dashboard no longer waits for remote overview loading before rendering.
Search/category/selection retain ownership of the document list's actions.

The student UI runner uses actual dashboard/overview/Review/revision components,
IndexedDB, main client and snapshot parsing. HTTP/IPC and preview iframe are
fixtures; it verifies explicit Ready and the fresh result on returning home,
offline/reconnect, account change and local workspace. Shared `desktop-ui-fixture`
owns Vite/Chrome setup and cleanup for this and the advisor runner. The advisor's
existing scenario body is unchanged and is not rerun for this extraction.

## Advisor desktop work

The desktop advisor queue requests `GET /submission?include_revision_work=1`
through `AdvisorClient` and `SubmissionClient`. The server reuses the authorized
inbox and `GuidanceRevisions::readySubmissionIds` also used by its web dashboard.
The opt-in response includes pending submissions plus completed submissions with
ready revision work, and `ready_revision_submissions` contains IDs only. Revision
instructions/anchors are fetched at the existing target boundary. Default listings
stay unchanged; older servers can omit the extra field.

The main client validates that ready IDs exist in the response, then filters the
directory by active mentorship and recipient as before. `advisorSubmissionWork`
orders ready work first, then pending, oldest within each group. The existing list
links ready work to `?panel=revisions`; `Review` opens the snapshot viewer's existing
revision panel. Purged archives retain the existing authorized review/revisions
fallback. Readiness never changes submission status and no polling or automatic
transition is added. Refresh obtains current work; stale links recheck target access.

`advisor-revision-work.test.ts` checks this client boundary/order. The isolated
`AdvisorDesktopWorkTest.php` checks actual API opt-in, legacy shape, scope and
resolved/revoked cases. The browser runner `advisor-desktop-work.integration.ts`
uses actual UI, main clients and snapshot parser with fixture HTTP/IPC and an
explicit preview-iframe stub; it does not verify PDF rendering or packaged IPC.

## Comparisons

`compareDocumentModels` is the existing branch comparison algorithm extracted as
an immutable-model operation. Branch comparison still owns local export/observation.
Submission comparison supplies two verified snapshots through `SnapshotReadModel`
and `renderModel()`, supporting the existing desktop and web snapshot formats.
The authenticated snapshot envelope owns the server document identity; an archive's
internal workspace ID can differ. Both archive hashes are verified before comparison.
`DocumentComparisonDialog`, `ComparisonChapter` and `comparison-text.ts` share the
change presentation instead of implementing another diff renderer.

The shared dialog opens document content first. Chapter selection includes
unchanged context; previous/next visit changed block groups within a chapter,
then continue across chapters. Both versions scroll to the first highlighted word
or object in a group when available. Insertions and deletions keep the corresponding
context visible on the other side. Details reveals technical values
and optional text diffs. Narrow windows switch between the two caller-provided
version labels. Source/access rules remain in the branch and submission owners;
there is no role-specific comparator. See the
[comparison verification](./testing.md#document-comparison) for the bounded UI fixtures.

For a submitted version, the prior version is the immediately preceding submission
to the same recipient for the same document. A purged immediate predecessor is
reported unavailable; it is not replaced silently with an older archive.
Before submitting, a student can compare the selected linked local document with
the latest submission to the selected recipient. This follows the existing
submission rule requiring its editor to be closed, so document settings and chapter
changes have finished saving. Neither comparison modifies drafts or sync bindings.

The same `LocalSubmissionComparison` is available from the local document row's
existing actions menu for a signed-in student in a cloud workspace. It reads the
selected document's actual cloud binding on demand; it does not infer identity or
changes from `updatedAt`, cloud status or the overview's first submission. One
recipient opens directly; multiple recipients require an explicit choice within
the shared dialog. Only the latest submission to that recipient is used, including
a purged record which displays unavailable rather than falling back to an older
snapshot. The submission-form caller also rechecks the latest recipient history.

`readLocalSubmissionHistory` keeps cloud and review session nonces separate,
validating their shared server/account and the history owner/document. The cloud
nonce is used for bindings; the review nonce for history/files. The editor's
`readDocumentVersions` follows the same session boundary, retaining an unknown
submission summary if review context is unavailable while cloud data is valid.

Before capture, the local comparator starts the existing source observer and
waits for its baseline. Local changes mark the viewed snapshot stale; Refresh
rechecks history and captures content again. A recipient that disappears after
Refresh is not replaced silently. Session/workspace changes clear old results;
closing ignores the pending load and releases the observer. Open editors,
unlinked documents, offline, permission errors and purged archives retain explicit
error/retry states. No polling, auto-export, upload, submit or merge is added.
The generic dialog only provides optional controls and an empty-message slot;
recipient rules remain in the submission owner.

## Reference usage

`documentReferenceUsage` is a pure index of grouped citations, reference targets and
their nested occurrences. It records source paths and authored IDs and ignores
cached numbering labels. Citation usage appears under each reference in the
existing reference lists, rather than in a separate editor tab or usage panel.
`CitationUsage` is shared by editor cards, the workspace library and snapshot
reference lists; bibliographic metadata supplies the displayed title, not the
stored reference key.

`useReferenceUsage` observes one batch of chapters and document titles through
`ReferenceRepository.usageChapters`. Editor lists count the active document and
overlay its current chapter buffer; workspace lists cover stored workspace
documents. Reading usage does not flush editors or write drafts. Snapshot lists
use their own immutable chapters and bibliography, with no workspace database
subscription. Source navigation in the editor reuses scanner navigation; snapshot
locations open their existing read-only source viewer. The repository's separate
deletion checks still flush and recheck usage before deleting a reference.

## Advisor entry

`SubmissionOverviewProvider` reads the server's audience for dashboard navigation
and the submission overview. `/dashboard` opens supervision for an advisor; explicit
local document navigation remains available. Sidebar labels and review entry points
do not grant permissions: all remote actions remain authorized by the server.

The web advisor dashboard reuses its existing list for work requiring attention.
`SubmissionService::inbox` still owns recipient/policy filtering.
`GuidanceRevisions::readySubmissionIds` reads only ready revisions belonging to
that reviewer and those authorized submission IDs, in one scoped read. No
instruction text, history or other reviewer's readiness enters the dashboard.

`advisorWork` places ready revisions first, then pending submissions, oldest first
within each group. The existing list displays at most five rows; its primary
action opens the first target. Revision actions link to the existing detail page's
`#revisions` section, including when the submission itself is already reviewed.
Submission status and revision status remain separate. Resolving the revision
removes that task on the next dashboard load; a pending submission can still need
review. No background polling, new panel, counter or automatic transition is used.
Other desktop/student dashboard changes in the roadmap remain separate work.

```sh
# Server checkout: focused unit ordering check
bun test tests/frontend/advisor-work.test.ts
# Desktop checkout: actual pages with temporary Laravel data
bun run test:integration:advisor-next-work
```

The browser runner checks pending → ready → completed submission → resolved
revision, correct target links, recipient isolation and a 390 px viewport. It
reuses `workflowWebFixture` for Vite/view/session setup and `workflowFixture` for
the isolated database/storage/PHP process. The source/archive and revision state
are fixture data; no production data is used. The corresponding isolated server
feature file is `tests/Feature/AdvisorNextWorkTest.php`.

The student web dashboard uses its existing primary action for the next open or
in-progress instruction. `GuidanceRevisions::nextStudentWork` checks document
ownership and current recipient assignments, then matches each instruction's
reviewer to its submission's recipient. In-progress work comes first; ready and
resolved revisions are left for their respective owners. The prop contains only
the submission ID and action kind, with no instruction text or source excerpt.

`Kerjakan revisi` opens that submission's `#revisions` section. If no eligible
recipient exists, the action opens the existing advisor setup page. Desktop
writing remains available in the header. No automatic status change or polling
is used; the next dashboard read observes updated work. The activity calendar
retains its own horizontal scroll and keyboard focus on narrow screens, while
its grid card can shrink to the viewport.

```sh
bun run test:integration:student-next-work
```

This actual-page fixture checks no-work, open/in-progress/ready transitions,
correct target navigation, retained desktop access and the calendar at 390 px.
Ownership, current-recipient, inactive-assignment and missing-advisor cases use
the isolated server test `tests/Feature/StudentNextWorkTest.php`.

## Verification and rollout

For desktop draft persistence, run only the checks needed for that behavior:

```sh
bun test tests/revision-draft.test.ts
bun run test:integration:revision-drafts
```

The UI fixture uses actual `GuidanceRevisions`/`useGuidanceRevisions`, browser
localStorage and simulated IPC in a temporary Chrome profile. It covers reload,
lost responses, restored retries, re-login scope, version conflicts, access denial,
storage failure and a 390 px viewport. Source locations use an immutable fixture
projection, not a new archive-reader or server authorization test. It needs the
sibling server's installed Puppeteer and a local Chrome executable; override
`--server-dir`/`--chrome-path` as needed. The default executable is macOS-specific.
DevTools uses a pipe, avoiding startup-log parsing. No browser is downloaded.
This does not certify packaged Electron restart, other operating systems or
deployed-server behavior. Closing the app during an in-memory storage failure
remains outside the successful persistence guarantee.

Focused checks cover session changes, recipient selection, snapshot identity,
grouped/nested usage, source anchors, transitions, conflicts and idempotency.
Native UI fixtures use isolated data and simulated bridges; they do not prove
connectivity to a deployed server or a packaged application.

The server change requires migration
`2026_11_22_100000_create_guidance_revisions_tables.php`. Apply it through the normal
server deployment process before enabling revisions against that server. Development
checks use SQLite in memory and fake file storage; they do not migrate the user's
application database. Older servers can continue their existing submission flow,
but their revision endpoint is unavailable.
