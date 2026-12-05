export interface DevStackCommand {
  name: string;
  command: string;
  cwd: string;
  env?: Record<string, string>;
}
export interface DevStackPlan {
  desktop: string;
  server: string;
  urls: { server: string; web: string; desktop: string };
  commands: DevStackCommand[];
}
export interface DevStackExit {
  command: { name: string };
  exitCode: number | string;
}
export type DevStackRunner = (
  commands: DevStackCommand[],
  options: {
    prefix: string;
    prefixColors: string[];
    killOthers: string[];
    successCondition: string;
    restartTries: number;
  },
) => { result: Promise<DevStackExit[]> };
export function createDevStackPlan(options?: {
  desktop?: string;
  server?: string;
}): DevStackPlan;
export function runDevStack(
  plan: DevStackPlan,
  run?: DevStackRunner,
): Promise<{ ok: boolean; exits: DevStackExit[] }>;
