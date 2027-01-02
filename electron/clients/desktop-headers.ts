import { version } from "../../package.json";

export const desktopPlatformHeaders = { "X-HighTex-Desktop-Platform": process.platform };
export const desktopVersionHeaders = { "X-HighTex-Desktop-Version": version };

export const desktopSocketHeaders = {
  ...desktopPlatformHeaders,
  ...desktopVersionHeaders,
  "X-HighTex-Desktop-Arch": process.arch,
};
