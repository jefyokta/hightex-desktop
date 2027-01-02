import { useState, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import { siApple, siLinux, siClaude, siGooglegemini, siGithubcopilot, siAndroid, siCursor, siOpencode } from "simple-icons";
import { Monitor, Plug, SquareTerminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { t, type LocaleKey } from "@/utils/lang";
import { useIPC } from "@/hooks/use-ipc";
import type { McpState, Peer, Proof } from "../../shared/mcp";
import { Endpoint } from "./copy-action";

export function mcpError(cause: unknown) {
  const message = cause instanceof Error ? cause.message : String(cause);
  const key = message.match(/mcp\.[a-zA-Z]+/)?.[0];
  return key ? t(key as LocaleKey) : message.includes("EADDRINUSE") ? t("mcp.portBusy") : message;
}

export function AgentIcon({ name }: { name: string }) {
  const agent = /claude/i.test(name) ? siClaude : /gemini/i.test(name) ? siGooglegemini :
    /copilot|visual studio code/i.test(name) ? siGithubcopilot : /cursor/i.test(name) ? siCursor :
    /opencode/i.test(name) ? siOpencode : undefined;
  return agent ? <svg className="size-4 shrink-0 fill-current" aria-hidden viewBox="0 0 24 24"><path d={agent.path}/></svg> :
    /codex|acp/i.test(name) ? <SquareTerminal size={16}/> : <Plug size={16}/>;
}

export function PeerDetails({ peer }: { peer: Peer }) {
  const os = /^(macOS|iOS)$/.test(peer.os) ? siApple : peer.os === "Linux" ? siLinux :
    peer.os === "Android" ? siAndroid : peer.os === "Windows"
      ? { path: "M1 1h10v10H1zm12 0h10v10H13zM1 13h10v10H1zm12 0h10v10H13z" } : undefined;
  const icon = (value: typeof os, fallback: ReactNode) => value
    ? <svg className="size-4 shrink-0 fill-current" aria-hidden viewBox="0 0 24 24"><path d={value.path}/></svg> : fallback;
  return <div className="min-w-0 space-y-1 break-words">
    <strong className="flex items-center gap-2 font-medium">
      <AgentIcon name={peer.name}/>
      <bdi className="min-w-0 break-all">{peer.name || t("mcp.unknown")}</bdi>
    </strong>
    <span className="flex items-center gap-2 text-xs text-muted-foreground">
      {icon(os, <Monitor size={16}/>)}{peer.os || t("mcp.os")} · {peer.ip || t("mcp.waiting")} · {peer.kind.toUpperCase()}
    </span>
  </div>;
}

export function Address({ url }: { url: string }) {
  return <div className="flex flex-wrap items-center justify-between gap-3">
    <Endpoint url={url} />
    {/^https?:\/\/\d/.test(url) && !url.startsWith("http://127.") &&
      <Disclosure label={t("mcp.qr")} triggerClassName="text-xs">
        <QRCodeSVG size={112} value={url} marginSize={4} title={url}/>
      </Disclosure>}
  </div>;
}

type DialogProps = {
  title: string; description: string; submit: string; close(): void;
  children?: ReactNode; cancel?: string;
};

export function ActionDialog({ title, description, children, close, submit, cancel, run, native }: DialogProps & {
  run(device: boolean): Promise<void>; native?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const act = async (device = false) => {
    if (pending) return;
    setPending(true);
    setError("");
    try { await run(device); }
    catch (cause) { setError(mcpError(cause)); }
    finally { setPending(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !pending) close(); }}>
    <DialogContent data-editor-ui="" className="max-h-[88dvh] overflow-y-auto motion-reduce:animate-none sm:max-w-md"
      showCloseButton={false}>
      <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
      <form className="grid min-w-0 gap-4" onSubmit={e => { e.preventDefault(); void act(); }}>
        {children}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        {native && <Button type="button" variant="outline" disabled={pending} onClick={() => void act(true)}>{t("mcp.native")}</Button>}
        <DialogFooter className="flex-wrap">
          <Button type="button" variant="ghost" disabled={pending} onClick={close}>{cancel ?? t("mcp.cancel")}</Button>
          <Button type="submit" disabled={pending}>{submit}{pending && "…"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

function Secret({ label, change, next }: { label: string; change(value: string): void; next?: boolean }) {
  return <label className="grid gap-1.5">{label}
    <Input required minLength={next ? 8 : 1} maxLength={1024} type="password" autoComplete={next ? "new-password" : "off"}
      onChange={e => change(e.target.value)}/>
  </label>;
}

export function VerifyDialog({ state, run, ...props }: DialogProps & {
  state: McpState; run(proof: Proof): Promise<void>;
}) {
  const [password, setPassword] = useState("");
  return <ActionDialog {...props} native={state.available && state.native} run={device => run(device || password)}>
    {props.children}
    <Secret label={t(state.cloud ? "mcp.cloud" : "mcp.password")} change={setPassword}/>
  </ActionDialog>;
}

export type OwnerAction = "setup" | "change" | "recover" | "enable" | "disable";
export function OwnerDialog({ action, state, close }: {
  action: OwnerAction; state: McpState; close(saved: boolean): void;
}) {
  const api = useIPC("writing").writing;
  const [previous, setPrevious] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [code, setCode] = useState("");
  const device = action === "enable" || action === "disable";
  if (code) return <Dialog open><DialogContent showCloseButton={false} data-editor-ui="">
    <DialogTitle>{t("mcp.code")}</DialogTitle><DialogDescription>{t("mcp.saveCode")}</DialogDescription>
    <code className="select-text rounded-md bg-muted p-3 break-all">{code}</code>
    <Button onClick={() => close(true)}>{t("mcp.savedCode")}</Button>
  </DialogContent></Dialog>;
  return <ActionDialog title={t(`mcp.${action}`)} description={t(device || action === "setup" ? "mcp.mandatory" : "mcp.confirmStop")}
    submit={t(`mcp.${action}`)} close={() => close(false)} run={async () => {
      if (next !== again) throw Error("mcp.mismatch");
      const result = await api.update(device ? { type: "native", password: previous, enabled: action === "enable" }
        : { type: "password", previous, next, recover: action === "recover" });
      if (result) setCode(result);
      else close(true);
    }}>
    {action !== "setup" && <Secret label={t(action === "recover" ? "mcp.code" : state.cloud ? "mcp.cloud" : "mcp.password")} change={setPrevious}/>}
    {!device && <><Secret label={t("mcp.next")} next change={setNext}/><Secret label={t("mcp.again")} next change={setAgain}/></>}
  </ActionDialog>;
}
