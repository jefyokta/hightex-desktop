# Desktop/server workflow contracts

The Laravel controller/service owns response serialization and authorization;
the desktop client owns decoding and session scope. Shared TypeScript contracts
describe the decoded application data, not a second wire-format authority.
Changing either side must preserve the other consumer or document a migration.

## Owners and current wire shapes

| Operation       | HTTP contract                                                                                                                                   | Server owner                                      | Desktop owner                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------- |
| Direct login    | `POST /api/login`: `{data:{user,token}}`                                                                                                        | `ExtensionController::login`, Sanctum             | Session/auth integration; HTTP fixture verifies this compatibility endpoint |
| Browser login   | `POST /api/auth/desktop`, then `/exchange`                                                                                                      | `DesktopAuthController`                           | `AuthClient`; browser/code lifecycle has its own fixtures                   |
| Current account | `GET /api/me`: user under `message`                                                                                                             | `ExtensionController::user`, `ApiAuth`            | Account/session consumers                                                   |
| Logout          | `DELETE /api/logout`: `{message}`; token revoked                                                                                                | `ExtensionController::logout`                     | Auth/session transport                                                      |
| Cloud versions  | `GET /api/v2/documents/commits`: `{commits:[]}`                                                                                                 | `DocumentSyncController::commits`                 | `CloudSyncClient.list`                                                      |
| Cloud push      | Multipart `POST /api/v2/documents/push`: `{changed,sha256}`; stale base is `409 conflict`                                                       | `DocumentSyncController`, `DocumentSyncService`   | `CloudSyncClient.push`                                                      |
| Cloud pull      | `GET /api/v2/documents/pull`: bytes plus `X-HighTex-SHA256` and document ID; `204` empty, `404` unavailable                                     | `DocumentSyncController::pull`                    | `CloudSyncClient.pull` and acceptance lifecycle                             |
| Recipients      | `GET /api/submission/recipients`: `{data:[{id,name,roles}]}`                                                                                    | `RecipientResolver`, API Submission controller    | `SubmissionClient.recipients`                                               |
| Submit          | `POST /api/submission`, explicit `recipient_id`: `201 {data:submission}`                                                                        | `SubmissionService`, API Submission controller    | `SubmissionClient.create`                                                   |
| Submission file | `GET /api/submission/{id}/file`: immutable bytes and snapshot checksum/document ID                                                              | `SubmissionPolicy`, `SubmissionService.download`  | `SubmissionClient.file`                                                     |
| Revisions       | GET/POST `/api/submission/{id}/revisions`, PATCH `/{revision}`: `{data:{document_id,submission_id,recipient_id,can_manage,can_progress,items}}` | `GuidanceRevisionController`, `GuidanceRevisions` | `GuidanceClient`, `shared/guidance-contract.ts`                             |

The submission list has audience-dependent wire shapes; its existing decoder is
`parseSubmissionList`. Revision items/events use the existing camelCase fields
within the outer snake_case envelope. IDs are decoded to strings where required.
Do not duplicate this parsing in a test wrapper or infer permission from role
labels shown by a sidebar.

Cloud SHA-256 identifies semantic archive content under the shared fingerprint
policy. Submission snapshot SHA-256 identifies exact immutable bytes. These
hashes are not interchangeable. Anchors retain the original snapshot hash,
chapter/path/optional node ID and quoted source; they do not migrate to a new
submission automatically. See [guidance revisions](./guidance-revisions.md) and
[sync policies](./cloud-document-sync-policies.md).

Repeated revision writes retain the same UUID. Conflicting expected versions
return HTTP 409 and decode to `state_changed`; an uncertain write is reconciled
before an explicit retry. Being another active advisor of the same student does
not grant access to the selected recipient's snapshot or revisions. The student
can mark progress/ready; the assigned advisor resolves the instruction.

Auth/validation/domain failures retain their owning responses. Unexpected sync
failures use the additive diagnostic UUID described in sync policies. Supporting
that field does not authorize automatic retries or report submission.

## Run the HTTP integration

From the desktop checkout, after installing both repositories' dependencies:

```sh
bun run test:integration:workflow
bun run test:integration:workflow --server-dir /absolute/path/hightex
```

The runner starts its own loopback PHP server. It creates a new SQLite database,
storage, generated password, application key, and cache paths under a temporary
fixture directory. The PHP host selects that directory as its environment path,
so the application's normal `.env` is not loaded. It migrates only the temporary
database and seeds `RolePermissionSeeder` plus `WorkflowDemoSeeder` there. It
does not run the destructive `data:dev` / `data:refresh` commands.

The runner uses production `CloudSyncClient`, `SubmissionClient` and
`GuidanceClient` against real Laravel routes, policies, storage and Sanctum:

1. Authenticate a student, assigned advisor, and another active advisor; reject
   an invalid token.
2. Push and pull a valid desktop archive, verify its content fingerprint, repeat
   unchanged content, and reject a stale parallel draft with a conflict.
3. Submit an exact snapshot to one explicit advisor and verify its byte hash.
   Deny the other advisor access to the snapshot and revision list.
4. Create a revision twice with the same identity, update progress twice with
   one identity, reject a stale version, mark ready, and resolve as the advisor.
5. Logout and confirm the revoked token no longer accesses `/me`.

The fixture has a bounded deadline, stops only its own child server, and retains
its temporary artifacts for diagnosis. `workflow-contract.json` records step
names and HTTP method/path/status, without passwords, bearer tokens or document
bodies. It never accepts an existing server URL. Queued derived indexing jobs
remain in the temporary database; no worker, mail transport, installer or GUI is
started. Code/transport assertions are not proof of browser UX, deep-link
handling, native PDF geometry or a deployed environment.

For API examples use the server's [existing HTTP request file](../../../hightex/docs/document-sync-requests.http)
and [API client guide](../../../hightex/docs/API_CLIENT.md). Manual examples use
environment variables/response references instead of embedded credentials.
The automated runner is the reproducible contract check; no new collection or
independent API schema is introduced.

Run only the fixture needed by the changed contract. The normal unit suite does
not discover this `.integration.ts` script. The server's focused seeder test is
`tests/Feature/WorkflowDemoSeederTest.php`; use the isolated environment described
in [Local development](../../CONTRIBUTING.md#local-development). Browser authorization-code flow, expired email
verification and packaged/platform fixtures remain separate checks. No broad
suite rerun is implied by editing these documents.

## Cookie-session web revisions

The web detail/review pages share one revision panel. `/submission/{id}/revisions`
GET/POST and PATCH `/{revision}` reuse `GuidanceRevisionController` and the same
service/policy as API clients. `/submission/{id}/source` supplies source locations
from that immutable archive. Both require verified web auth and a matching
`X-HighTex-Account-ID`; a stale tab cannot replay a draft after an account switch.
Web writes carry CSRF headers and remain under Laravel request-forgery handling.
Laravel 13 can also accept valid same-origin Fetch Metadata.

`SubmissionArchive` owns the supported JSON projection used by the existing
snapshot writer and source adapter. The adapter preserves chapter/path/node IDs,
quoted source and the exact archive byte hash. The live document is never used as
a replacement source. Missing/purged/unreadable source disables source choices;
existing instructions and history retain their owning authorization.

The web client preserves uncertain write identity until a fresh listing confirms
it or allows an explicit identical retry. A version conflict requires a fresh
read before another action. `RevisionDraftStore` stores web instruction text,
selected source, replies and pending request payloads in browser localStorage.
Origin scopes the server; keys isolate account/document/submission. Restoring
reads server state before offering an explicit retry. Cookies and CSRF are read
from the current authenticated session, never persisted as part of a draft.
Storage failure keeps text in memory with a message and sends no new request
until its identity can be saved. Unreadable records remain untouched. Closed
clients ignore late responses, preserving a newer panel's draft.

```sh
bun run test:integration:workflow-web
bun run test:integration:workflow-web-drafts
```

This fixture uses actual web detail/review pages, temporary Laravel sessions,
SQLite/storage/cache, a fixture-only view shell, and a private Chrome profile.
It covers advisor → student → advisor, a dropped reply/retry, a phone viewport,
and recipient denial. The server's installed Vite/Puppeteer and a local Chrome
are prerequisites. Pass `--server-dir`/`--chrome-path` when needed; the default
Chrome path targets macOS. The test uses Vite dev transforms and does not build
the application, start Electron, deploy assets or download a browser.

The shared test host checks its marker and isolated database before bootstrapping.
It selects local runtime behavior for the browser fixture so testing shortcuts
do not bypass request-forgery checks. A cross-site request without a token is
explicitly rejected. Its private view shell reuses the production Inertia
middleware props. API and browser fixtures share the temporary-host lifecycle.

`workflowWebFixture` now owns the common Vite entry, Blade shell, cookie-session
configuration and initialization for these web fixtures. `workflowFixture`
continues owning the temporary database, storage and PHP child. The advisor
dashboard runner opts into the actual dashboard entry; the revision runners keep
their existing detail/review entries. Setup failure closes its Vite listener.

The drafts runner checks only the added persistence behavior on actual pages:
reload, Chrome process restart with re-login, lost responses, failed listing,
reconnect, exact retry, concurrent version conflict, storage failure and account
changes. Detail and review restore the same scoped draft. It uses DevTools over a
pipe and an isolated browser profile; it does not run the older browser suite.
The corresponding server test is `tests/frontend/web-guidance-draft.test.ts`.
No server API/schema or desktop database version changes. Rollback keeps the new
draft keys intact. Packaged Electron restart and deployed environments remain
separate verification scopes.
