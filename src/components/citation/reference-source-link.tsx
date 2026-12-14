import type { ComponentProps } from "react";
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
        "inline min-w-0 text-xs text-blue-600  underline-offset-2 hover:decoration-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
    </a>
  );
}
