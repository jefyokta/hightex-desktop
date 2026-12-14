import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--success-bg": "var(--workspace-success-soft, var(--popover))",
          "--success-text": "var(--workspace-success, var(--foreground))",
          "--success-border":
            "color-mix(in oklab, var(--workspace-success, var(--border)) 28%, transparent)",
          "--error-bg": "var(--workspace-danger-soft, var(--popover))",
          "--error-text": "var(--workspace-danger, var(--destructive))",
          "--error-border":
            "color-mix(in oklab, var(--workspace-danger, var(--border)) 28%, transparent)",
          "--warning-bg": "var(--workspace-warning-soft, var(--popover))",
          "--warning-text": "var(--workspace-warning, var(--foreground))",
          "--warning-border":
            "color-mix(in oklab, var(--workspace-warning, var(--border)) 28%, transparent)",
          "--info-bg": "var(--workspace-info-soft, var(--popover))",
          "--info-text": "var(--workspace-info, var(--foreground))",
          "--info-border":
            "color-mix(in oklab, var(--workspace-info, var(--border)) 28%, transparent)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
