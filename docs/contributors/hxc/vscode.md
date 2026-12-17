# VS Code extension for source preview

The internal extension in [`tooling/vscode-hxc`](../../../tooling/vscode-hxc) wraps the HXC maintainer CLI in VS Code. Use it to validate an unpacked source folder or `.hxc` archive and watch its preview PDF while editing, without saving or publishing in Admin. It runs as a workspace-local extension; there is no installable package, build step, or runtime dependency beyond Bun and VS Code.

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
| **HXC: Start Live Preview** (`hightexHxc.startPreview`) | Prompts for the source and identity when needed, lists main documents from the current HighTex Desktop workspace and shows a QuickPick, asks whether to include the HighTex watermark, then runs `tooling/hxc.ts dev` with a deterministic `--out` path in the OS temp directory. The QuickPick also keeps manual document ID entry as a fallback. Output and CLI errors stream to **HighTex HXC**; the status bar shows `Watching`. Only one preview runs at a time; starting another replaces it. Available from the Explorer folder context menu. |
| **HXC: Stop Live Preview** (`hightexHxc.stopPreview`) | Stops the active preview process and resets the status bar. |
| **HXC: Open Latest Preview** (`hightexHxc.openPreview`) | Opens the latest successfully rendered preview PDF in a VS Code editor tab using the built-in PDF Preview. The status bar item also triggers this command. |

Validation is explicit; saving a file does not run validation on its own, and file diagnostics are not populated from the live preview path. The live preview runs the CLI's own validation and keeps the last successful PDF while continuing to watch after an error. The preview input stays ephemeral: the extension never creates an `.hxc` archive, installs a category package, writes the format catalog, or changes Admin drafts and Desktop document pins.

Preview PDFs are written under `<OS temp>/hightex-hxc-preview/vscode/<source-hash>/<document-id>.pdf`, with the document ID sanitized for filenames. The path is outside the source folder, and `Open Latest Preview` remembers the last source and document ID in workspace state.

## Settings

| Setting | Default | Purpose |
| --- | --- | --- |
| `hightexHxc.bunPath` | `bun` | Bun executable used to run `tooling/hxc.ts`. Set an absolute path when VS Code does not inherit your terminal `PATH`. |
| `hightexHxc.cliPath` | empty | Explicit path to `tooling/hxc.ts`. Empty resolves the workspace `tooling/hxc.ts`, then `../hxc.ts` relative to the extension. |
| `hightexHxc.openPreviewAfterRender` | `true` | Opens the preview PDF in a VS Code editor tab inside the built-in PDF Preview after the first successful render. Later renders refresh that tab automatically. Disable to open it only through **Open Latest Preview**. |

The category, resource version, minimum Desktop version, and sample document ID are remembered per workspace state. Clearing workspace state resets those prompts.

## Limitations

- Validation diagnostics are file-level only at line 0; `hxc validate --json` returns the first error without line or column, and cause entries are included in the diagnostic message. Invalid CLI usage is shown from plain stderr.
- Live preview failures appear in the output channel rather than as file diagnostics, and the process keeps watching after a failed render.
- Document discovery asks the running HighTex Desktop app for the active workspace through a `hightex://cli` URL request. Desktop must be registered as the `hightex://` handler and include the CLI route. If Desktop cannot be reached or rejects the request, the command logs the reason and falls back to manual entry.
- Closing the extension host window stops the active preview process. Starting a preview while another is active stops the previous one first.

## Verify

Unit tests for the extension helpers cover argument construction, source detection, validation and document output parsing, diagnostics paths, CLI resolution, document ordering, and preview path rules.

```sh
bun test tests/vscode-hxc.test.ts
```

The extension entry point itself requires a VS Code Extension Development Host. Manually verify **Validate Source** on a folder without a manifest and on an archive, inspect the diagnostic and output channel for an invalid source, start and stop **Start Live Preview** while editing a file, confirm the last PDF remains after an invalid edit, and check **Open Latest Preview**. [Admin review workflow](./admin.md#review-a-candidate-on-desktop).
