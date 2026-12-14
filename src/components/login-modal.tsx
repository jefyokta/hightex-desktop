import { useIPC } from "@/hooks/use-ipc";
import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { useAuthModal } from "../context/auth-modal-context";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { t } from "@/utils/lang";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

export const LoginModal = () => {
  const { loginOpen, closeLogin } = useAuthModal();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<"direct" | "browser">();
  const [browser, setBrowser] = useState<BrowserLoginState>({ status: "idle" });
  const [error, setError] = useState<string>();
  const operation = useRef(false);
  const generation = useRef(0);
  const failureMessage =
    error || (browser.error && t(`desktop_auth.errors.${browser.error}`));
  const completeLogin = useCallback(() => {
    window.dispatchEvent(new Event("workspaces:changed"));
    closeLogin();
  }, [closeLogin]);
  useEffect(() => {
    if (!loginOpen) {
      setPassword("");
      setBusy(false);
      setPending(undefined);
      setError(undefined);
      return;
    }
    let active = true;
    const check = async () => {
      try {
        const next = await useIPC("session").session.browser.status();
        if (!active) return;
        setBrowser(next);
        if (next.status === "authenticated") completeLogin();
      } catch {
        if (active) setError(t("desktop_auth.errors.request_failed"));
      }
    };
    void check();
    const timer = setInterval(() => void check(), 1000);
    return () => {
      active = false;
      clearInterval(timer);
      generation.current += 1;
    };
  }, [loginOpen, completeLogin]);
  const run = async (kind: "direct" | "browser" | "cancel") => {
    if (operation.current) return;
    operation.current = true;
    const request = generation.current;
    setBusy(true);
    setError(undefined);
    if (kind !== "cancel") setPending(kind);
    try {
      if (kind === "cancel") {
        await useIPC("session").session.browser.cancel();
        setBrowser({ status: "idle" });
        return;
      }
      const result =
        kind === "browser"
          ? await useIPC("session").session.browser.start()
          : await useIPC("session").session.signIn(email, password);
      if (request !== generation.current) return;
      if (!result.ok) setError(t(`desktop_auth.errors.${result.error}`));
      else if (kind === "direct") {
        setPassword("");
        completeLogin();
      } else setBrowser(result.data as BrowserLoginState);
    } catch {
      if (request === generation.current)
        setError(t("desktop_auth.errors.request_failed"));
    } finally {
      operation.current = false;
      if (request === generation.current) {
        setBusy(false);
        setPending(undefined);
      }
    }
  };
  const openSite = async (path: string) => {
    try {
      const url = await useIPC("hightex").hightex.serverUrl(path);
      await useIPC("file").file.openExternal(url);
    } catch {
      toast.error(t("desktop_auth.open_site_failed"));
    }
  };
  const waiting =
    browser.status === "waiting" || browser.status === "exchanging";
  return (
    <Dialog
      open={loginOpen}
      onOpenChange={(open) => {
        if (!open) closeLogin();
      }}
    >
      <DialogContent className="workspace-dialog flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="shrink-0 px-6 pt-6">
          <DialogTitle>{t("desktop_auth.title")}</DialogTitle>
          <DialogDescription>{t("desktop_auth.description")}</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 space-y-4 overflow-y-auto px-6 py-5">
          {failureMessage && (
            <p
              role="alert"
              className="rounded-lg bg-destructive/5 px-3 py-2 text-sm text-destructive"
            >
              {failureMessage}
            </p>
          )}
          {waiting ? (
            <div className="space-y-3">
              <p
                role="status"
                className="flex items-start gap-2 text-sm text-muted-foreground"
              >
                <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin" />
                {t(
                  browser.status === "exchanging"
                    ? "desktop_auth.exchanging"
                    : "desktop_auth.waiting",
                )}
              </p>
              <Button
                variant="outline"
                className="w-full"
                disabled={busy}
                onClick={() => void run("cancel")}
              >
                {t("desktop_auth.cancel")}
              </Button>
            </div>
          ) : (
            <Button
              className="workspace-primary w-full"
              disabled={busy}
              onClick={() => void run("browser")}
            >
              {busy && pending === "browser" && (
                <LoaderCircle className="size-4 animate-spin" />
              )}
              {t("desktop_auth.browser")}
            </Button>
          )}
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              void run("direct");
            }}
          >
            <Input
              value={email}
              type="email"
              autoComplete="username"
              placeholder={t("desktop_auth.email")}
              aria-label={t("desktop_auth.email")}
              required
              disabled={busy || waiting}
              onChange={(event) => setEmail(event.target.value)}
            />
            <Input
              value={password}
              type="password"
              autoComplete="current-password"
              placeholder={t("desktop_auth.password")}
              aria-label={t("desktop_auth.password")}
              required
              disabled={busy || waiting}
              onChange={(event) => setPassword(event.target.value)}
            />
            <Button
              type="submit"
              variant="outline"
              className="w-full"
              disabled={busy || waiting}
            >
              {busy && pending === "direct" && (
                <LoaderCircle className="size-4 animate-spin" />
              )}
              {t("desktop_auth.direct")}
            </Button>
          </form>
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span>{t("desktop_auth.register_prompt")}</span>
            <button
              type="button"
              className="font-medium text-foreground underline underline-offset-3 hover:text-foreground/80"
              onClick={() => void openSite("/register")}
            >
              {t("desktop_auth.register")}
            </button>
            <span aria-hidden="true" className="text-muted-foreground/60">·</span>
            <button
              type="button"
              className="font-medium text-foreground underline underline-offset-3 hover:text-foreground/80"
              onClick={() => void openSite("/login")}
            >
              {t("desktop_auth.recover")}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
