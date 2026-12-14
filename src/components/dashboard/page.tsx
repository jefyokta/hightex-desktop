import type { ComponentProps, ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CircleAlert, CircleCheck, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader, type PageTone } from "./page-header";
import { usePageHeaderSlot } from "./page-header-slot";

const widths = {
  default: "",
  reading: "mx-auto max-w-4xl",
  narrow: "mx-auto max-w-3xl",
} as const;

export const Page = ({
  eyebrow,
  title,
  description,
  actions,
  header,
  tone,
  width = "default",
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  header?: ReactNode;
  tone: PageTone;
  width?: keyof typeof widths;
}) => {
  const slot = usePageHeaderSlot();
  const body =
    width === "default" ? (
      children
    ) : (
      <div className={cn("space-y-7", widths[width])}>{children}</div>
    );
  const headerNode = header ?? (
    <PageHeader
      eyebrow={eyebrow}
      title={title}
      description={description}
      actions={actions}
      tone={tone}
    />
  );

  return (
    <div className={cn("workspace-page space-y-5", className)} {...props}>
      {slot ? createPortal(headerNode, slot) : headerNode}
      {body}
    </div>
  );
};

export const PageSection = ({
  title,
  description,
  actions,
  flush,
  contentClassName,
  className,
  children,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  flush?: boolean;
  contentClassName?: string;
  className?: string;
  children: ReactNode;
}) => (
  <Card className={className}>
    {(title || description || actions) && (
      <CardHeader>
        {title && <CardTitle>{title}</CardTitle>}
        {description && <CardDescription>{description}</CardDescription>}
        {actions && (
          <CardAction>
            <div className="workspace-actions flex flex-wrap items-center gap-2">
              {actions}
            </div>
          </CardAction>
        )}
      </CardHeader>
    )}
    <CardContent className={cn(flush && "px-0", contentClassName)}>
      {children}
    </CardContent>
  </Card>
);

export const PageInset = ({
  className,
  ...props
}: ComponentProps<"div">) => (
  <div className={cn("rounded-xl bg-muted", className)} {...props} />
);

export const Panel = ({
  eyebrow,
  title,
  description,
  actions,
  className,
  children,
  ...props
}: ComponentProps<"section"> & {
  eyebrow?: string;
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) => (
  <section className={cn("workspace-card p-5 sm:p-6", className)} {...props}>
    {(eyebrow || title || description || actions) && (
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          {eyebrow && (
            <p className="workspace-eyebrow flex items-center gap-2">
              {eyebrow}
            </p>
          )}
          {title && (
            <h2 className="text-lg leading-snug font-semibold tracking-tight">
              {title}
            </h2>
          )}
          {description && (
            <div className="max-w-prose text-sm leading-relaxed text-muted-foreground">
              {description}
            </div>
          )}
        </div>
        {actions && (
          <div className="workspace-actions flex flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    )}
    {children}
  </section>
);

export const Stat = ({
  label,
  value,
}: {
  label: ReactNode;
  value: ReactNode;
}) => (
  <div>
    <p className="workspace-stat-value">{value}</p>
    <p className="mt-1 text-xs text-muted-foreground">{label}</p>
  </div>
);

const noticeIcons = {
  muted: null,
  destructive: CircleAlert,
  warning: AlertTriangle,
  info: Info,
  success: CircleCheck,
} as const;

export const PageNotice = ({
  tone = "muted",
  action,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  tone?: keyof typeof noticeIcons;
  action?: ReactNode;
}) => {
  const Icon = noticeIcons[tone];
  return (
    <div
      role={tone === "destructive" ? "alert" : "status"}
      className={cn("workspace-notice", className)}
      data-tone={tone}
      {...props}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && (
          <Icon
            data-notice-icon
            className="mt-px size-3.5 shrink-0"
            aria-hidden="true"
          />
        )}
        <div className="min-w-0">{children}</div>
      </div>
      {action}
    </div>
  );
};
