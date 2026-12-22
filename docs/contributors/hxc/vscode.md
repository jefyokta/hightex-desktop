# VS Code extension for source preview

The internal extension in [`tooling/vscode-hxc`](../../../tooling/vscode-hxc) wraps the HXC maintainer CLI in VS Code. Use it to validate an unpacked source folder or `.hxc` archive and watch a live HTML preview beside your code, without saving or publishing in Admin. The extension runs from the checkout with Bun and VS Code. Preview also requires HighTex Desktop registered as the `hightex://` handler. Use a Desktop version that supports the live preview request or select PDF mode for older versions.

## Launch

Open the HighTex Desktop checkout in VS Code and start an Extension Development Host from the repository root.

```sh
bun run hxc:vscode
```

The command runs `code` with `--extensionDevelopmentPath` pointing at the absolute `tooling/vscode-hxc` path and opens the checkout. If the `code` command is unavailable, install it with **Shell Command: Install 'code' command in PATH** from the Command Palette, or invoke the VS Code CLI binary directly with the same `--extensionDevelopmentPath` argument and an absolute extension path. The extension resolves the CLI from `hightexHxc.cliPath` when set, otherwise the workspace `tooling/hxc.ts`, otherwise the adjacent `tooling/hxc.ts`.

## Commands

| Command | Behavior |
| --- | --- |
| **HXC: Validate Source** (`hightexHxc.validate`) | Runs `tooling/hxc.ts validate --json` once for the selected folder, the active file's source folder, or a chosen workspace source. Prompts for category, version, and optional minimum Desktop version when the source has no `manifest.json`. Shows the result in the **HighTex HXC** output channel and a notification. Validation failures also create a file-level diagnostic. Available from the Explorer folder context menu. |
| **HXC: Start Live Preview** (`hightexHxc.startPreview`) | Prompts for the source and identity when needed, lists main documents from the current HighTex Desktop workspace and shows a QuickPick, asks whether to include the HighTex watermark, then runs `tooling/hxc.ts dev` with a deterministic `--out` path in the OS temp directory. The QuickPick also keeps manual document ID entry as a fallback. The status bar tracks the session. **HighTex HXC** shows CLI errors and timing information. Starting a preview replaces the prior session. Available from the Explorer folder context menu. |
| **HXC: Stop Live Preview** (`hightexHxc.stopPreview`) | Stops the active preview process and resets the status bar. |
| **HXC: Open Latest Preview** (`hightexHxc.openPreview`) | Reveals the active panel or opens the last saved preview after the watcher stops. The status bar item also triggers this command. |

## Edit and review

1. Run **HXC: Start Live Preview** and choose a document in the same category. The panel opens beside the source editor and leaves keyboard focus in the editor.
2. Choose a section and use the arrows to move through physical pages. Use **−** or **+** to zoom and click the percentage to fit the width again. Saving preserves the section, local page, scroll and zoom when available.
3. Save your HXC changes. Desktop validates the source, cancels superseded work and reuses one renderer. For eligible sections the panel shows a provisional page while Desktop composes the whole document. Generated indexes and the bibliography wait for the complete render. Check numbering, links and references once the status reads **Live**. **Refresh** rereads the source and sample document.
4. If a save fails, the panel keeps the last complete result. Inspect the message and the diagnostic in **Problems**, correct the source and save again.
5. Choose **Generate PDF** for the normal Desktop export of the current source and sample document, including the selected watermark. This opens the result in VS Code. HTML updates skip native printing.

Closing the tab leaves the watcher running. Click the HXC status item to reopen it. **Stop Live Preview** terminates the session. The last complete preview remains under `<OS temp>/hightex-hxc-preview/vscode/<source-hash>/<sanitized-document-id>.json` or `.pdf`. These files contain document data and embedded resources. Use sample documents. No HXC package is installed and no Admin draft, format catalog or document pin is changed.

The webview displays Desktop's page map, portable CSS, embedded images and fonts. Its scriptless sandbox isolates the document from the toolbar. The extension streams control events through the Bun child and uses temporary files for large frames. It exposes no local HTTP server.

## Settings

| Setting | Default | Purpose |
| --- | --- | --- |
| `hightexHxc.bunPath` | `bun` | Bun executable used to run `tooling/hxc.ts`. Set an absolute path when VS Code does not inherit your terminal `PATH`. |
| `hightexHxc.cliPath` | empty | Explicit path to `tooling/hxc.ts`. Empty resolves the workspace `tooling/hxc.ts`, then `../hxc.ts` relative to the extension. |
| `hightexHxc.previewMode` | `html` | Choose `pdf` to generate a PDF on every save. Restart the preview to switch. |
| `hightexHxc.openPreviewAfterRender` | `true` | Show the live panel at startup or open the first successful PDF in PDF mode. Disable to use **Open Latest Preview** manually. |

The category, resource version, minimum Desktop version, and sample document ID are remembered per workspace state. Clearing workspace state resets those prompts.

## Limitations

- Validation diagnostics are file-level only at line 0; `hxc validate --json` returns the first error without line or column, and cause entries are included in the diagnostic message. Invalid CLI usage is shown from plain stderr.
- PDF mode reports errors in the output channel. Restart live preview after switching Desktop workspaces.
- Document discovery asks the running HighTex Desktop app for the active workspace through a `hightex://cli` URL request. Desktop must be registered as the `hightex://` handler and include the CLI route. If Desktop cannot be reached or rejects the request, the command logs the reason and falls back to manual entry.
- Closing the extension host window stops the active preview process. Starting a preview while another is active stops the previous one first.

## Verify

Unit tests for the extension helpers cover argument construction, source detection, validation and document output parsing, diagnostics paths, CLI resolution, document ordering, and preview path rules.

```sh
bun test tests/vscode-hxc.test.ts
```

The extension entry point itself requires a VS Code Extension Development Host. Manually verify **Validate Source** on a folder without a manifest and on an archive, inspect the diagnostic and output channel for an invalid source, start and stop **Start Live Preview** while editing a file, confirm the previous HTML view remains after an invalid edit, generate a PDF, and check **Open Latest Preview**. [Admin review workflow](./admin.md#review-a-candidate-on-desktop).
