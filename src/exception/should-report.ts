import { useIPC } from "@/hooks/use-ipc";
import React, { useState } from "react";
import { toast } from "sonner";
// import { useAuthModal } from "@/context/auth-modal-context";
// import { useUser } from "@/hooks/use-user";
import { ApplicationError } from "./interfaces/application-error";
import { ShouldNotified } from "./interfaces/should-notified";
import { truncate } from "@/utils/truncate";
import { t } from "@/utils/lang";

function ReportIssueAction({ description }: { description: string }) {
  // const { user } = useUser();
  // const { openLogin } = useAuthModal();
  const [sending, setSending] = useState(false);

  const report = async () => {
    try {
      setSending(true);
      await useIPC("hightex").hightex.reportError({
        title: t("error.report.unexpected_error"),
        description,
      });
      toast.success(t("error.report.sent"));
    } catch (error) {
      toast.error(t("error.report.send_failed"), {
        description: truncate(ApplicationError.normilize(error), 100),
        action: {
          label: t("error.report.copy_error"),
          onClick: async () => {
            const formatted = [
              "### Error Details",
              `- **Title**: ${t("error.report.unexpected_error")}`,
              `- **Timestamp**: ${new Date().toISOString()}`,
              `- **Platform**: ${navigator.userAgent}`,
              "",
              "```text",
              description,
              "```",
            ].join("\n");

            try {
              await navigator.clipboard.writeText(formatted);
              toast.success(t("error.report.copied"));
              await useIPC("file").file.openPath(
                "https://github.com/jefyokta/hightex-desktop/issues/new",
              );
            } catch {
              toast.error(t("error.report.copy_failed"));
            }
          },
        },
      });
    } finally {
      setSending(false);
    }
  };

  return React.createElement(
    "button",
    {
      type: "button",
      disabled: sending,
      onClick: report,
      className:
        "text-sm font-medium border p-1 px-1.5 rounded-sm disabled:opacity-60",
    },
    sending ? t("error.report.sending") : t("error.report.button"),
  );
}

export class ShouldReport extends ShouldNotified {
  constructor(
    description: string,
    prevErr?: unknown,
    action?: React.ReactNode,
  ) {
    let previous = "";
    if (prevErr !== undefined) {
      try {
        previous = ApplicationError.normilize(prevErr);
      } catch {
        previous = String(prevErr);
      }
    }
    const detail =
      previous && previous !== description
        ? `${description}\n${previous}`
        : description;
    super({
      message: t("error.report.unexpected_error"),
      description: detail,
      action: action
        ? React.createElement(
            "div",
            { "data-document-error-actions": "" },
            action,
            React.createElement(ReportIssueAction, { description: detail }),
          )
        : React.createElement(ReportIssueAction, { description: detail }),
    });
    this.cause = prevErr;
  }
}
