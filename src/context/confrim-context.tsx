import { useEffect, useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button";
import { t } from "@/utils/lang";

import {
  registerConfirm,
  type ConfirmDialogOptions,
  type ConfirmResult,
} from "@/utils/confirm";

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  const [options, setOptions] = useState<ConfirmDialogOptions | null>(null);

  const [resolver, setResolver] = useState<
    ((value: ConfirmResult) => void) | null
  >(null);

  useEffect(() => {
    registerConfirm((options) => {
      return new Promise<ConfirmResult>((resolve) => {
        setOptions(options);
        setResolver(() => resolve);
        setOpen(true);
      });
    });
  }, []);

  const close = (result: ConfirmResult) => {
    resolver?.(result);

    setOpen(false);
    setOptions(null);
    setResolver(null);
  };

  return (
    <>
      {children}

      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!v) {
            close(false);
          }
        }}
      >
        <DialogContent
          className="workspace-dialog flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
          showCloseButton={false}
          {...(!options?.desc && { "aria-describedby": undefined })}
        >
          <DialogHeader className="min-h-0 gap-2 overflow-y-auto p-6 [overflow-wrap:anywhere]">
            <DialogTitle className="text-lg leading-snug font-semibold tracking-tight">
              {options?.title}
            </DialogTitle>
            {options?.desc && (
              <DialogDescription className="whitespace-pre-line leading-relaxed">
                {options.desc}
              </DialogDescription>
            )}
          </DialogHeader>
          <DialogFooter className="workspace-dialog-actions">
            <Button data-confirm-cancel variant="secondary" onClick={() => close(false)}>
              {options?.cancelText ?? t("common.cancel")}
            </Button>
            {options?.alternativeText && (
              <Button variant="outline" onClick={() => close("alternative")}>
                {options.alternativeText}
              </Button>
            )}
            <Button
              data-confirm-action
              variant={options?.destructive ? "destructive" : "default"}
              className={options?.destructive ? undefined : "workspace-primary"}
              onClick={() => close(true)}
            >
              {options?.confirmText ?? t("common.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
