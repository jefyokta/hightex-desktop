import { useEffect, useState } from "react";

export type Job = {
  name: string;
  task: (...args: any) => Promise<any>;
};

interface ProgressJobProps {
  jobs: Job[];
  started: boolean;
  onSuccess: (path: string) => void;
  onError: (jobIndex: number, error: unknown) => void;
}

export function ProgressJob({ jobs, started, onSuccess, onError }: ProgressJobProps) {
  const [stage, setStage] = useState(0);
  const [detail, setDetail] = useState("");

  useEffect(() => {
    if (!started) return;

    // Keep the same job snapshot for the entire run, even if preferences change.
    const controller = new AbortController();
    const { signal } = controller;
    const update = (message: string) => {
      if (!signal.aborted) setDetail(message);
    };
    const run = async () => {
      let result;
      for (const [index, job] of jobs.entries()) {
        if (signal.aborted) return;
        setStage(index);
        update(job.name);
        try {
          result = await job.task(result, update, signal);
        } catch (error) {
          if (!signal.aborted) onError(index, error);
          return;
        }
      }
      if (!signal.aborted) onSuccess(result);
    };
    void run();
    return () => controller.abort();
  }, [started]);

  if (!started) return null;
  return (
    <div role="status" className="min-w-0 flex-1 space-y-2 text-sm">
      <div className="flex justify-between gap-3">
        <span className="wrap-anywhere">{detail}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground">{stage + 1} / {jobs.length}</span>
      </div>
      <progress aria-label={jobs[stage]?.name} className="block h-1 w-full accent-foreground"
        value={stage} max={jobs.length} />
    </div>
  );
}
