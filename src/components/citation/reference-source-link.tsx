import type { ComponentProps } from "react";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { useIPC } from "@/hooks/use-ipc";
import { cn } from "@/lib/utils";
import { t } from "@/utils/lang";

export function ReferenceSourceLink({
  href,
  className,
  children,
  ...props
}: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  const { file } = useIPC("file");
  return (
    <a
      {...props}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 rounded-md text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      onClick={(event) => {
        event.preventDefault();
        void (async () => {
          try {
            await file.openExternal(href);
          } catch {
            toast.error(t("citation.viewer.open_failed"));
          }
        })();
      }}
    >
      {children}
      <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
    </a>
  );
}
