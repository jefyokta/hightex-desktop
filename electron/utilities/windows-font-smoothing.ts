import { execFile } from "node:child_process";
import { win32 } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

// Read the live Windows preference. A registry value may differ from the
// current session. Only the explicit enable operation calls the setter.
const api = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class FontSmoothing {
    [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", SetLastError = true)]
    public static extern bool Read(uint action, uint param, out int value, uint flags);

    [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW", SetLastError = true)]
    public static extern bool Write(uint action, uint param, IntPtr value, uint flags);
}
'@
`;

const enable = `
# SPI_SETFONTSMOOTHING, TRUE, SPIF_UPDATEINIFILE | SPIF_SENDCHANGE
if (-not [FontSmoothing]::Write(0x004B, 1, [IntPtr]::Zero, 3)) {
    throw 'SPI_SETFONTSMOOTHING failed'
}
`;

const read = `
$value = 0
if (-not [FontSmoothing]::Read(0x004A, 0, [ref]$value, 0)) {
    throw 'SPI_GETFONTSMOOTHING failed'
}
[int]($value -ne 0)
`;

export async function windowsFontSmoothing(action: "read" | "enable") {
  const root = process.env.SystemRoot;
  if (process.platform !== "win32" || !root || !win32.isAbsolute(root))
    throw Error("Windows system directory unavailable");
  const powershell = win32.join(
    root,
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  const script = api + (action === "enable" ? enable : "") + read;
  const { stdout } = await run(
    powershell,
    ["-NoProfile", "-NonInteractive", "-Command", script],
    { windowsHide: true, timeout: 5000, encoding: "utf8" },
  );
  const result = stdout.trim();
  if (result === "1") return true;
  if (result === "0") return false;
  throw Error("Unexpected response from SPI_GETFONTSMOOTHING");
}
