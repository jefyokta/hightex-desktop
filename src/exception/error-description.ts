import { CategoryPackageError } from "./category-package-error";

export interface ErrorDetails {
  message: string;
  path?: string;
  reason?: string;
  causes?: string[];
}

function compact(value: string, limit: number) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

/** Summarizes an error and its cause chain without exposing package contents. */
export function describeError(error: unknown, causeLimit = 5, causeLength = 300): ErrorDetails {
  const details: ErrorDetails = {
    message: error instanceof Error ? error.message : String(error),
  };
  if (error instanceof CategoryPackageError) {
    details.path = error.path;
    details.reason = error.reason;
  }
  const causes: string[] = [];
  let cause = error instanceof Error ? error.cause : undefined;
  for (let depth = 0; cause && depth < causeLimit; depth++) {
    causes.push(compact(cause instanceof Error ? cause.message : String(cause), causeLength));
    cause = cause instanceof Error ? cause.cause : undefined;
  }
  if (causes.length) details.causes = causes;
  return details;
}
