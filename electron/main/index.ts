import "dotenv/config";
import { readFileSync } from "node:fs";
import tls from "node:tls";
import { getCliArgs, isCliInvocation } from "./cli-args";
import { initializeWorkspace } from "../workspaces/bootstrap";
import { app } from "electron";

function trustLocalCa() {
  const file = process.env.LOCAL_CA_CERT?.trim();
  if (!file || !process.env.LOCAL_SERVER?.startsWith("https://")) return;
  let certificate: string;
  try {
    certificate = readFileSync(file, "utf8");
  } catch (error) {
    throw new Error(`Unable to read LOCAL_CA_CERT at ${file}`, {
      cause: error,
    });
  }
  tls.setDefaultCACertificates([
    ...tls.getCACertificates("default"),
    certificate,
  ]);
}

async function main() {
  // Hold the lock at the shared installation root, before changing userData.
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  trustLocalCa();
  initializeWorkspace();
  // Deliberately dynamic: services must not open legacy/global stores first.
  const [{ Application }, { CLIApplication }] = await Promise.all([
    import("./application"),
    import("./cli-application"),
  ]);
  const cliArgs = getCliArgs();
  if (isCliInvocation(cliArgs)) new CLIApplication(cliArgs).bootstrap();
  else new Application().bootstrap();
}
void main().catch((error) => {
  console.error("Unable to initialize workspace", error);
  process.exitCode = 1;
});
