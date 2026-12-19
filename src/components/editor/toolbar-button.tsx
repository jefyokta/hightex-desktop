import { forwardRef, type ComponentPropsWithoutRef } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";

type ToolbarButtonProps = ComponentPropsWithoutRef<"button"> & {
  icon: LucideIcon;
  tour?: string;
  active?: boolean;
  handleHover?: boolean;
};

export const ToolbarButton = forwardRef<HTMLButtonElement, ToolbarButtonProps>(
  function ToolbarButton(
    {
      icon: Icon,
      tour,
      active,
      handleHover = true,
      title,
      disabled,
      className,
      children,
      ...props
    },
    ref,
  ) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            ref={ref}
            type="button"
            data-tour={tour}
            aria-pressed={active}
            title={title}
            aria-label={title}
            disabled={disabled}
            className={cn(
              "flex size-8 items-center justify-center rounded-md p-1 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-pressed:bg-(--tool-selected) aria-pressed:text-(--workspace-brand-ink) disabled:cursor-not-allowed disabled:opacity-40",
              handleHover && "hover:bg-(--tool-hover)",
              className,
            )}
            {...props}
          >
            <Icon
              className={cn("size-4 shrink-0", props["aria-busy"] === true && "motion-safe:animate-spin")}
            />
            {children}
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom">{title}</TooltipContent>
      </Tooltip>
    );
  },
);
