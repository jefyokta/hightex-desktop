import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type PageTone = "ink" | "lime";

export const PageHeader = ({
  title,
  description,
  eyebrow,
  actions,
  tone,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  tone: PageTone;
}) => (
  <header
    className={cn(
      "workspace-masthead",
      tone === "lime" && "workspace-masthead-lime",
    )}
  >
    <div className="flex w-full flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-auto basis-64">
        {eyebrow && (
          <p className="workspace-eyebrow flex items-center gap-2">
            <span className="truncate">{eyebrow}</span>
          </p>
        )}
        <h1
          className={cn(
            "text-2xl leading-[1.25] font-semibold tracking-[-0.035em] text-foreground sm:text-[26px]",
            eyebrow && "mt-1.5",
          )}
        >
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-pretty text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="workspace-actions flex min-w-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  </header>
);
