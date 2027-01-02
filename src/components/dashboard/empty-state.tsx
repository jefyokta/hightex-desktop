import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const EmptyState = ({
  icon,
  title,
  description,
  action,
  compact,
  className,
  ...props
}: ComponentProps<"div"> & {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) => (
  <div
    className={cn(
      "flex min-w-0 flex-col items-center justify-center px-5 text-center wrap-anywhere",
      compact ? "min-h-32 py-8" : "min-h-56 py-10",
      className,
    )}
    {...props}
  >
    {icon && (
      <span className="mb-4 grid size-12 place-items-center rounded-[10px] bg-muted text-muted-foreground [&>svg]:size-6 [&>svg]:stroke-[1.5]">
        {icon}
      </span>
    )}
    <p className="text-base font-semibold">{title}</p>
    {description && (
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
        {description}
      </p>
    )}
    {action && (
      <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>
    )}
  </div>
);
