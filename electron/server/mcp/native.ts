import { BrowserWindow, systemPreferences } from "electron";
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { release } from "node:os";
import { promisify } from "node:util";

const run = promisify(execFile);
const powershell = join(process.env.SystemRoot ?? "C:\\Windows", "System32/WindowsPowerShell/v1.0/powershell.exe");
const action = "com.hightex.mcp.verify";
// Desktop consent uses the foreground HWND. The two IIDs are from the Windows
// SDK's UserConsentVerifierInterop.h and Windows.Security.Credentials.UI.h.
const hello = (hwnd: bigint) => `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
[ComImport, Guid("39e050c3-4e74-441a-8dc0-b81104df949c"), InterfaceType(ComInterfaceType.InterfaceIsIInspectable)]
interface IUserConsentVerifierInterop {
    [return: MarshalAs(UnmanagedType.IInspectable)]
    object RequestVerificationForWindowAsync(IntPtr window, [MarshalAs(UnmanagedType.HString)] string message, [In] ref Guid iid);
}
public static class HighTexConsent {
    public static object Request(object factory, long hwnd) {
        var iid = new Guid("fd596ffd-2318-558f-9dbe-d21df43764a5");
        return ((IUserConsentVerifierInterop)factory).RequestVerificationForWindowAsync(new IntPtr(hwnd), "HighTex MCP", ref iid);
    }
}
'@
$verifier = [Windows.Security.Credentials.UI.UserConsentVerifier,Windows.Security.Credentials.UI,ContentType=WindowsRuntime]
$result = [Windows.Security.Credentials.UI.UserConsentVerificationResult,Windows.Security.Credentials.UI,ContentType=WindowsRuntime]
$factory = [System.Runtime.InteropServices.WindowsRuntime.WindowsRuntimeMarshal]::GetActivationFactory($verifier)
$operation = [HighTexConsent]::Request($factory, ${hwnd})
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetGenericArguments().Count -eq 1 } | Select-Object -First 1
$task = $asTask.MakeGenericMethod($result).Invoke($null, @($operation))
$task.GetAwaiter().GetResult().ToString()
`;

export function nativeAvailable() {
  if (process.platform === "darwin") return systemPreferences.canPromptTouchID();
  if (process.platform === "win32") return Number(release().split(".")[2]) >= 22000 && existsSync(powershell);
  return process.platform === "linux" && existsSync("/usr/bin/pkcheck") &&
    existsSync("/usr/share/polkit-1/actions/com.hightex.mcp.policy");
}

export async function verifyNative() {
  if (!nativeAvailable()) return false;
  try {
    if (process.platform === "darwin") await systemPreferences.promptTouchID("HighTex MCP");
    else if (process.platform === "win32") {
      const window = BrowserWindow.getFocusedWindow();
      if (!window) return false;
      const handle = window.getNativeWindowHandle();
      const hwnd = handle.length === 8 ? handle.readBigUInt64LE() : BigInt(handle.readUInt32LE());
      const { stdout } = await run(powershell, ["-NoProfile", "-NonInteractive", "-Command", hello(hwnd)],
        { windowsHide: true, timeout: 60000 });
      return stdout.trim() === "Verified" && !window.isDestroyed();
    } else {
      const start = readFileSync("/proc/self/stat", "utf8").split(") ").pop()!.split(" ")[19];
      await run("/usr/bin/pkcheck", ["--action-id", action, "--allow-user-interaction",
        "--process", [process.pid, start, process.getuid!()].join(",")], { timeout: 60000 });
    }
    return true;
  } catch { return false; }
}
