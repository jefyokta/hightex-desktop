export interface DevCheck {
  id: string;
  status: "ok" | "warn" | "info" | "fail";
  message: string;
}

export interface DevDoctorOptions {
  desktop?: string;
  server?: string;
  serverUrl?: string;
  native?: boolean;
  ports?: number[];
  command?: (
    program: string,
    args: string[],
    options?: {
      cwd: string;
      env: NodeJS.ProcessEnv;
      timeout: number;
      maxBuffer: number;
    },
  ) => {
    status: number | null;
    stdout?: unknown;
    stderr?: unknown;
  };
  request?: (url: URL, options: RequestInit) => Promise<Response>;
}

export function collectDevChecks(
  options?: DevDoctorOptions,
): Promise<DevCheck[]>;
export function checkLoopbackPort(
  port: number,
): Promise<Pick<DevCheck, "status" | "message">>;
