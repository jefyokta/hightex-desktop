import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { t } from "@/utils/lang";
import { NoticeMarkdown } from "./notice-markdown";
import { InboxAction } from "./inbox-action";
import { useNavigate } from "react-router-dom";
import { useIPC } from "@/hooks/use-ipc";
import { useUser } from "@/hooks/use-user";
import { useOnline } from "@/hooks/use-online";
import { useWorkspaces } from "@/hooks/use-workspaces";
import { useSubmissionOverview } from "@/context/submission-overview-context";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const Context = createContext<ReturnType<typeof useInboxSession> | null>(null);
export const useInbox = () => useContext(Context);

export function InboxProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const { state } = useWorkspaces();
  const profile = state?.profiles.find(item => item.id === state.activeId);
  const account = user && profile?.type === "cloud" && profile.accountId === String(user.id)
    ? profile.accountId : undefined;
  const inbox = useInboxSession(account);
  return (
    <Context.Provider value={account ? inbox : null}>
      {children}
      {account && inbox.notice?.account === account && (
        <Dialog open onOpenChange={() => inbox.dismiss()}>
          <DialogContent>
            <DialogTitle className="break-words">{inbox.notice.title}</DialogTitle>
            <DialogDescription asChild className="max-h-[60vh] min-w-0 overflow-auto text-foreground">
              <div>
                <NoticeMarkdown body={inbox.notice.body} openLink={async url => {
                  try {
                    await useIPC("file").file.openExternal(url);
                  } catch {
                    toast.error(t("citation.viewer.open_failed"));
                  }
                }} />
              </div>
            </DialogDescription>
          </DialogContent>
        </Dialog>
      )}
    </Context.Provider>
  );
}

function useInboxSession(account?: string) {
  const api = useIPC("hightex").hightex?.inbox;
  const online = useOnline();
  const navigate = useNavigate();
  const { refresh: refreshUser } = useUser();
  const refreshOverview = useSubmissionOverview()?.refresh;
  const [result, setResult] = useState<InboxPage | null>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ account: string; title: string; body: string }>();
  const generation = useRef(0);
  const revision = useRef(0);
  const last = useRef(0);
  const previous = useRef<{ account: string; submission: string; academic?: string }>();
  const retry = useRef<number>();
  const attempts = useRef(0);

  const refresh = useCallback(async (force = true) => {
    if (!account || !api || (!force && Date.now() - last.current < 30000)) return;
    window.clearTimeout(retry.current);
    const request = ++revision.current;
    try {
      const page = await api.page({ filter: "all", cached: !online });
      if (request !== revision.current || (page && page.accountId !== account)) return;
      attempts.current = 0;
      last.current = Date.now();
      setFailed(false);
      setResult(page);
      const submission = page?.items.find(item => item.target)?.id ?? "";
      const academic = page?.items.find(item => item.kind === "academic")?.id;
      const prior = previous.current;
      previous.current = { account, submission, academic };
      if (online && prior?.account === account) {
        const updated = academic && academic !== prior.academic;
        if (updated || submission !== prior.submission) void refreshOverview?.();
        if (updated) await refreshUser();
      }
    } catch {
      if (request !== revision.current) return;
      setFailed(true);
      if (online && attempts.current < 3) {
        const delay = 2000 * 3 ** attempts.current++;
        retry.current = window.setTimeout(() => void refresh(), delay);
      }
    }
  }, [api, account, online, refreshOverview, refreshUser]);

  useEffect(() => {
    setResult(undefined);
    setNotice(undefined);
    setFailed(false);
    setBusy(false);
    if (previous.current?.account !== account) previous.current = undefined;
    if (!account || !api) return;
    attempts.current = 0;
    const off = api.onChange(() => void refresh());
    void refresh();
    const focus = () => void refresh(false);
    window.addEventListener("focus", focus);
    return () => {
      generation.current++;
      revision.current++;
      window.clearTimeout(retry.current);
      off();
      window.removeEventListener("focus", focus);
    };
  }, [account, api, refresh]);

  const page = result?.accountId === account ? result : undefined;

  async function open(item?: InboxItem) {
    if (busy || !online || !page) return false;
    const session = generation.current;
    setBusy(true);
    try {
      if (!item) {
        await api.readAll(page.through);
      } else {
        const detail = await api.read(item.id);
        if (session !== generation.current) return false;
        const path = InboxAction.path(item);
        if (path) {
          navigate(path);
        } else {
          const title = detail.title || item.title;
          if (!title || detail.body === null) throw new Error("Notice unavailable");
          setNotice({ account: page.accountId, title, body: detail.body });
        }
      }
      if (session !== generation.current) return false;
      setFailed(false);
      return true;
    } catch {
      if (session === generation.current) setFailed(true);
      return false;
    } finally {
      if (session === generation.current) setBusy(false);
    }
  }

  return {
    page, online, failed, busy, refresh, open, notice,
    dismiss: () => setNotice(undefined),
    unsupported: !api || (online && result === null),
  };
}
