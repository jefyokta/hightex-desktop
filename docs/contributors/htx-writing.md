# HTX writing in Desktop

Desktop uses the browser entry point `@hightex/htx/translator` from HTX 0.3.0. Both **Evaluate HTX** and agent drafts use `src/editor/htx.ts`. Manual evaluation works offline without MCP and resolves citations from the current workspace. The agent sees only references used in the authorized document and those staged for its draft.

## Connection lifetime

The document toolbar starts an opt-in Streamable HTTP listener. Its default address is `http://127.0.0.1:23121/mcp`. Use OAuth discovery on loopback and HTTPS. Older clients can send the per-session token in the HTTP `Authorization` header with the Bearer scheme. Closing or reloading the window, leaving the document, or stopping MCP revokes access. Ordinary chapter navigation keeps the session. The client may forward content to a third-party model.

The main process binds the server to the owning editor window and workspace. It validates the Host, Origin when present, and token before handing requests to the SDK. The preload forwards validated calls to the active renderer. The protocol exposes HTX Markdown and block metadata. The editor retains the native schema, transactions and storage lifecycle.

The session mode applies to both external and ACP credentials. `get_document` reports the mode, working version name, write access and review state. In `readOnly`, clients can read document tools and chat. The default is `readOnly`. The `interactive` mode requires local approval for every draft.

In `workspace`, Desktop checks the local branch and its parent at authorization and again at commit. After evaluation the preview waits for layout and typing to finish. Poll `get_draft_status` until the draft reaches a terminal state. An `accepted` receipt with `target: "branch"` means the working version was saved. After the last draft call `request_review` to pause edits. The user can resume in Desktop. Only the local comparison UI can confirm merging an agent branch. A changed parent opens a comparison where the user can explicitly replace the entire main document. Desktop checks both reviewed snapshots and saves a recovery copy first. The agent cannot authorize replacement.

During review, **Ask only** keeps the pause. **Resume & send** and Enter resume on delivery of the matching MCP ticket or dispatch of the local ACP prompt. The client can then reread `get_document` before beginning a draft. External messages, incoming tool calls and closing Compare leave the review state unchanged.

## Access controls

The Electron handlers authorize the active workspace and main frame. The editor owns the document binding. Settings can revoke a session by ID. The server starts without credentials. The owner verifies each manual grant, ACP launch or interactive approval. A transfer to an agent version must reach the destination editor, check its parent and acknowledge readiness before code issuance.

The modules under `electron/server/mcp` own network selection, certificate handling, owner verification, OAuth, credentials and history. The workspace directory is `~/.hightex/mcp/<workspace-id>`. Only the OS-encrypted server key persists. The generated issuer key signs one leaf and is discarded. Export the public issuer for generated certificates. For institution certificates, use the institution's trust chain. Linux administrators can install `resources/linux/com.hightex.mcp.policy` under `/usr/share/polkit-1/actions/` to enable uncached self-authentication. The app does not install policies or trust anchors.

HTTPS and the primary HTTP loopback resource advertise OAuth metadata. Plain LAN HTTP and the separate ACP listener omit discovery. After a successful exchange, Desktop saves up to 100 public client registrations per workspace in `clients.json`, scoped to the resource URL. An explicitly portless loopback IP callback permits a variable port. The code exchange requires the exact callback used during authorization. Use the exact resource URL at authorization and exchange. Each code is single use and expires after one minute. Manual grants bind to the first source address. A bearer token is transferable, so clients on the same address with a copied token cannot be distinguished. Never share it.

For Cloud profiles, the configured HTTPS API must implement `POST auth/confirm-password` under Sanctum. A successful JSON response contains `verified: true` and the active account ID as a string in `account`. Desktop never uses login as a fallback.

## Client setup

In **Settings → MCP → Setup guide**, the **Connection** tab offers five CLI registrations and three editor configurations. Expand each step to inspect the copied command or JSON. The **Agent prompts** tab contains the read-only connection test, MCP chat prompt and writing instructions. Click the endpoint in the header to copy its URL. See the [user guide](../users/id/02-format-dan-referensi/htx-mcp.md) for commands, client scopes, reconnecting and removal.

`src/mcp/client-setup.ts` uses OAuth by default on loopback and HTTPS. The VS Code Copilot Global entry uses `mcpServers.hightex` with the URL, HTTP transport and tools. Omit authorization headers so the client can discover OAuth. Each session needs fresh consent.

Plain LAN HTTP and the optional manual mode use token references. Only **Copy token** writes a credential to the clipboard. Shell launchers prompt without echoing the value and limit the environment change to the launch. For VS Code Copilot Global in manual mode, use `${HIGHTEX_MCP_TOKEN}` in the header and start `code .` from the prompted shell after quitting the previous instance. Only the legacy Local option uses editor-managed `servers` and a password input. Cursor uses `${env:HIGHTEX_MCP_TOKEN}`.

## Document and review tools

| Session | External MCP | Local ACP | Additional access |
|---|---:|---:|---|
| Read only | 20 | 18 | Document inspection, guidance, questions and session note lookup |
| Interactive | 30 | 28 | Drafts, resource staging, metadata and proposed comments |
| Working version | 33 | 31 | Comparison, recovery copies and review pause |

ACP transports prompts itself. Only external clients receive `wait_for_message` and `send_message`. Both paths use the same registry, dispatch checks and editor session. The last selected client and last successful OAuth endpoint guide setup. Neither grants access.

| Task | Public call |
|---|---|
| Selection from a sent message | `read_attachment` with the delivered ID |
| Outline, section and range | `get_outline`, then `read_chapter` with `section` set to the heading start or with `start` and `end` |
| Cursor and statistics | `inspect_document` with `cursor_context` or `stats` |
| Find a record or fetch BibTeX | `list_references` with `query` or `key` |
| Citations | `inspect_document` with `citation_usage`, `unused_references` or `broken_citations` |
| Figures, tables and math | `read_image`, `read_table`, or `inspect_document` with `list_tables`, `list_equations` or `cross_references` |
| Insert a citation or edit a caption or table | `begin_draft`, `append_draft`, `evaluate_draft` with the verified citation or a complete replacement block retaining IDs |
| Validation and template coverage | `get_diagnostics` with `scanner` or `template` |
| Broken targets, repeated passages and word forms | `inspect_document` with `broken_references`, `duplicate_content` or `terminology` |
| Offer a jump or highlight | `guide_user` with `navigate` or `highlight` |
| Session comments | `list_comments`, `manage_comment` with `add` or `resolve` |
| Questions and short updates | `ask_user`, `report_progress` |
| Revision comparison, history and summary | `get_changes` with `changes`, `history` or `summary` and optional `before` and `after` recovery IDs |
| Recovery | `create_checkpoint` requests explicit local approval |
| Active chapter pages | `inspect_layout` with `settings`, `page_count`, `content`, `preview` or `diagnostics` |

Follow `next` using `offset` on paged responses. Chapter ranges are half-open and zero-based. Pages are one-based. Page reads require a settled published section result. Independent table cell breaks can yield several source boundaries instead of a contiguous slice. The preview uses the isolated section viewport. Avoid using previews to certify PDF fidelity or infer whole-document pagination.

Only visible records participate in reference checks. A complete unused bibliography inventory requires access beyond this grant. Repeated content uses normalized exact text. Terminology groups case variants. Template checks cover manually numbered headings, uncaptioned tables and literal abstract keywords. Scanner responses report plugin coverage and failures.

A HighTex chat attachment captures the committed selection in memory. Sending exposes the ID to that session. Keep at most 20 delivered passages. Pass `attachmentId`, `chapter` and the attachment revision for an inline selection draft. For multi-block content, check the chapter range and keep surrounding text intact. Unsaved attachments, questions and session comments are cleared when the session ends. Poll decisions using `ask_user` with the returned ID. Questions expire after two minutes. A comment or checkpoint needs its own approval. The comparison tool limits results to chapter and metadata changes in the authorized working version and its recovery copies. Parent text, profile fields and files stay private.

## Agent guidance

`electron/server/writing-guide.ts` supplies the server instructions at initialization. The same guide is available as the Markdown resource `hightex://guide/writing`, in the read-only tool `get_writing_guide` alongside the grammar, and in the `academic_writing` prompt with a required `task` argument. Prompt retrieval returns a user message for the client. All three routes are static and stay in the main process without accessing the editor. Keep the server instructions and localized **Copy instructions** text short and point to the tool for clients that skip resources.

The guidance covers scope, author voice, evidence, citations and review. Clients decide whether to follow it. Keep revision checks and approval in the editor.

## Client sequence

1. Call `get_writing_guide` once or read both `hightex://guide/writing` and `hightex://grammar/markdown`. Call `get_document`. Inspect `list_references`, `list_images` or `search_document` as needed.
2. Call `read_chapter` with a returned `chapter` key. Keep the opaque revision. Block indexes start at zero, excluding a managed chapter title. Preserve explicit IDs when rewriting content. Unsupported native fields cause a diagnostic instead of a lossy conversion.
3. For live selections use the exact revision from `read_selection`. For attached selections use the attachment revision and ID. For block edits use the `read_chapter` revision. Reread after any accepted or manual edit. Call `begin_draft` with a fresh `draftId`, chapter, revision and action. Use `insert` with a start index or omit it to append. Use `replace`, `delete` or `move` with a half-open range `[start,end)`. The destination for a move is an index before removal. For an inline edit, use `read_selection` and its revision with action `selection`. It accepts a cursor or a selection in one text block.
4. Send `draftId` and the latest numeric draft revision, initially zero, with each mutation. Stage BibTeX via `import_references` and raw base64 PNG, JPEG or WebP via `import_image`. Use returned keys and image names. Only assets used in accepted content are persisted. The reference repository resolves duplicate records and key collisions.
5. Stream exact chunks through `append_draft`, or submit the whole source via `update_draft`. Each successful mutation advances the revision. Delete and move need no source.
6. Call `evaluate_draft`. Correct diagnostics with `update_draft` and evaluate again. A successful preview locks that proposal for review or automatic saving. Wait for `get_draft_status` to return `accepted` before reading the next chapter. A client may call `cancel_draft`, and the user may reject in the editor. On disconnect or timeout, check status before retrying.
7. Undo uses normal editor history or the last 30 accepted changes in this session. The cross-chapter action checks the chapter digest before restoring a previous source. Imported library records survive Undo.

## Agent chat

### Selection, context and document tools

The selection toolbar and context menu expose one entry while a peer is connected. The inline form intercepts Mod-I only on an editable nonempty selection. It captures the original passage before focusing the input. A quick action can send immediately only when the active transport can receive it and the composer is empty, with no pending draft or paused review. Otherwise it stages the request for the user.

The @ picker uses the editable snapshot, chapter graph numbering and the same block offsets as the document tools. It carries validated tool arguments in the prompt. Chapter, section, table and comment links are checked against the source revision before sending. A comment ID is passed to `list_comments`. User replies stay in the session thread and agent replies use `manage_comment` with `action: "reply"` and require approval. Local health results use the same source locations, scanner and warnings. Capitalization and normalized duplicate checks are suggestions.

Writing preferences are explicit user input. Only the owning editor can read or update them via the session-bound preload bridge. The main process selects a private workspace file keyed by server, account and document identity. The renderer sends preferences with HighTex prompts and exposes them in `get_document.writingPreferences` when present. Clearing the field removes the local file. Neither access history nor exported documents store this value.

### External MCP chat

`WritingServer` owns one `WritingChat` per document grant. Only the external bearer token exposes `wait_for_message` and `send_message`. The optional agent name is a display label supplied by the caller. All clients holding the external token share access. The clipboard prompt contains no credentials.

1. The agent calls `wait_for_message` with optional `agent` and `timeoutSeconds` (1–50, default 45). The authenticated Streamable HTTP POST carries the tool result over SSE. The server keeps one request open independently of editor RPC. There is no separate GET stream, background agent launch or queue.
2. The owning renderer sees a ticket for this wait. Sending requires the same session and ticket. The tool returns `status: "message"`, `role: "user"`, `text` and a fresh `messageId`. The client decides how to process the tool result in its conversation.
3. The agent calls `send_message` with `replyTo` set to that ID and its answer in `text`. For multiple chunks, start at `part` 0 and set `more` to true until the last chunk. The server rejects mismatched IDs, out-of-order parts and replies over 96,000 UTF-16 code units or 256 chunks. A final reply allows another wait.
4. Aborting the HTTP request, cancelling the wait or reaching the timeout releases the listener. After delivery, cancelling the turn or reaching the five-minute deadline invalidates the reply ID. Draft review remains independent. Revoking MCP closes the chat. The renderer keeps the transcript across chapter switches and tab changes for the life of the connection.

The chat thread distinguishes a pending response from a partial reply. While waiting it shows the latest document tool requested with the external credential, without arguments or results. The label describes session activity since callers can share a token. Local ACP activity comes from the agent’s own tool and message events. Both panels clear their activity indicator when the turn ends.

### Local ACP chat

`DocumentAgent` validates the owning main frame, workspace, active server session and launch configuration. The native prompt shows the executable and argument vector. Only launch trusted programs. They run with the user's privileges, in a temporary working directory, with a limited set of inherited environment variables. Authentication belongs to the local agent.

`AgentClient` negotiates ACP v1 over stdio and requires HTTP MCP support. It provides the HighTex endpoint to `session/new` with a dedicated bearer token. New conversations rotate this token. Process exit and disconnect stop the grant. External and ACP credentials are mutually exclusive. ACP permission requests require explicit one-time approval. The client advertises no file or terminal operations.

`useAgentChat` lives with the document connection across chapter switches. It streams messages and tool activity, supports cancellation and includes the last review decision in the next user turn. The renderer keeps the conversation in memory. The agent may store its own history. A stopped turn can leave a draft available for review or cancellation.

## Streaming and persistence

- `shared/writing.ts` defines the tool schemas. `writing-tools.ts` registers the MCP tools, guide, grammar and prompt. Renderer reads go through `document-tools.ts`. `WritingSession` owns draft revisions, evaluation and decisions. `writingWarnings` flags manual subheading numbers and standalone tables without blocking valid HTX.
- `useChapterEditor` supplies a stable chapter dependency to Tiptap. Without it a React render can persist a temporary plugin veto as the editor's base editable option. The PDF lock saves and restores that base option independently. When a revision check crosses an asynchronous boundary, compare the current document structurally and recheck the editor, chapter and selection before locking.
- `ReviewState` preserves the committed ProseMirror state, including history and selection. `ReviewLock` prevents user document mutations from the start of a draft. `projectDraft` computes temporary transactions from that base and feeds the active editor view and presentation context. `DraftMarker` positions the caret and margin bar. Scrolling pauses following. Incomplete chunks retain the last usable projection. Clearing the source restores the original.
- `DraftTyping` masks pending prose using CSS highlights at ProseMirror positions. The cursor follows grapheme boundaries. Appends and corrections retain the visible prefix, and corrections preserve an unchanged suffix. Structured objects render whole. Animation frames only affect paint. Show all bypasses the rest of the current draft, and reduced motion skips the reveal.
- `DraftPanel` waits for the evaluated revision and layout before enabling acceptance. Reads, autosave, archive capture and PDF source comparison use the committed state. Rejection restores it. A chapter change during review requires confirmation and is blocked while applying.
- Acceptance prepares the final transaction with normalized identities and resolved reference keys. `Chapter.acceptReview` queues one IndexedDB transaction for the chapter and used resources. After success the editor restores the base and dispatches the change as one undoable edit. On failure the write rolls back and the user can cancel the draft or request a correction.

## Formula editing

Toolbar, selection, node views and standalone formula paste open the same `MathEditor`. It loads MathLive on demand, uses local fonts and previews through the existing KaTeX presentation. The clipboard parser recognizes delimited or typed LaTeX and single MathML formulas, preferring a TeX annotation when available. Check conversion through the preview. Mixed prose, code blocks and internal ProseMirror copies retain their normal paste path. Applying changes the native math node in one history step and preserves existing equation IDs.

## Focused checks

```sh
bun test tests/mcp-access.test.ts tests/mcp-inspection.test.ts tests/writing-metadata.test.ts tests/document-branches.test.ts tests/agent-client.test.ts tests/writing-chat.test.ts tests/writing-server.test.ts tests/htx-writing.test.ts tests/mcp-client-setup.test.ts
bun test tests/editor-persistence.test.ts tests/math-selection-transform.test.ts
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/mcp-authorization.cjs
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/htx-writing.cjs
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron tests/integration/branch-comparison.cjs
```

Set `HIGHTEX_TEST_MCP_INTERFACE` to the name of a private network interface to opt into a same-host HTTP and HTTPS listener test. The test uses random ports and contains no document data. A second physical device is still needed to check routing, trust and changes of address. The three-window approval fixture uses a temporary home and a test vault.

The hidden editor fixture rerenders the React chapter hook during review, checks both PDF lock release orders, types via the browser after approval and submits a second proposal on the same connection. It also exercises concurrent equivalent and changed document revisions, animation, reduced motion and cancellation. It uses an ephemeral local port, a temporary profile, the MCP SDK client, the production preload, native editor extensions and IndexedDB. It compares page-relative geometry and typography at 85% zoom through streaming, review and acceptance, including a forced page break. It also checks two chat turns across chapters with a fixture agent, save rollback, archive and PDF inputs, formula editing and the code language selector. It substitutes the workspace/window registry, workspace URL guard, permission prompt and navigation shell. Packaged applications and native PDF output require separate verification.
