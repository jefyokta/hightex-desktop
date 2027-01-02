import { Check, ChevronDown, Copy, CircleHelp, Settings, ShieldCheck, Plug } from "lucide-react";
import { clientChoice, type ClientChoice, type McpStatus } from "../../shared/mcp";
import type { WritingMode } from "../../shared/writing";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { t } from "@/utils/lang";
import { AgentIcon, Address, PeerDetails } from "./access";
import { clients, clientSetup, supportsOAuth } from "./client-setup";
import { copy } from "./copy-action";

function label(client: ClientChoice) {
  return client === "other" ? t("mcp.other") : client === "acp" ? t("writing.chatAcp") : clients[client];
}

const clientGroups = ["editorClients", "terminalClients", "otherClients"] as const;
const clientGroup: Record<ClientChoice, typeof clientGroups[number]> = {
  vscode: "editorClients", cursor: "editorClients", vscodeLocal: "editorClients",
  codex: "terminalClients", claude: "terminalClients", gemini: "terminalClients",
  copilot: "terminalClients", opencode: "terminalClients",
  other: "otherClients", acp: "otherClients",
};

export function ClientPicker({ value, change }: { value?: ClientChoice; change(client: ClientChoice): void }) {
  return <Select value={value ?? ""} onValueChange={id => change(clientChoice.parse(id))}>
    <SelectTrigger aria-label={t("mcp.pick")} className="h-10 w-full px-3"><SelectValue placeholder={t("mcp.pick")}/></SelectTrigger>
    <SelectContent position="popper" collisionPadding={10} data-editor-ui="" className="max-h-[min(30rem,var(--radix-select-content-available-height))]">
      {clientGroups.map(group =>
        <SelectGroup key={group}>
          <SelectLabel className="px-3 pt-2">{t(`mcp.${group}`)}</SelectLabel>
          {clientChoice.options.filter(id => clientGroup[id] === group).map(id => <SelectItem key={id} value={id} textValue={label(id)} className="py-2.5 data-[state=checked]:font-semibold">
            <span className="flex items-center gap-2.5"><AgentIcon name={label(id)}/>{label(id)}</span>
          </SelectItem>)}
        </SelectGroup>)}
    </SelectContent>
  </Select>;
}

export function SessionHeader({ status, client, settings }: {
  status?: McpStatus; client?: ClientChoice; settings(): void;
}) {
  const peer = status?.peer;
  const title = peer ? peer.name || t("mcp.unknown") : status && client ? label(client) : t("mcp.connectAgent");
  return <header className="flex min-w-0 items-center gap-2">
    <span className="mcp-identity" aria-hidden>
      {status ? <AgentIcon name={title}/> : <Plug size={17}/>}
    </span>
    <div className="min-w-0 flex-1">
      <strong className="block truncate text-sm font-semibold" title={title}>{title}</strong>
      {status && <p role="status" className="mt-0.5 text-xs text-muted-foreground">
        {t(status.connected ? "mcp.connected" : peer?.kind === "acp" ? "writing.connecting" : peer ? "mcp.issued" : "mcp.waiting")}
        {" · "}{t(`writing.${status.mode}`)}
      </p>}
    </div>
    <Button size="icon-sm" variant="ghost" title={t("mcp.settings")} aria-label={t("mcp.settings")} onClick={settings}><Settings/></Button>
  </header>;
}

export function AccessPicker({ mode, children }: { mode: WritingMode; children: React.ReactNode }) {
  return <Collapsible>
    <CollapsibleTrigger aria-label={t("mcp.permission")} className="group flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-[13px] hover:bg-muted">
      <span className="flex items-center gap-2 text-muted-foreground"><ShieldCheck size={16}/>{t("mcp.permission")}</span>
      <span className="flex items-center gap-1">{t(`writing.${mode}`)}<ChevronDown className="size-4 group-data-[state=open]:rotate-180"/></span>
    </CollapsibleTrigger>
    <CollapsibleContent className="pt-2">{children}</CollapsibleContent>
  </Collapsible>;
}

export type SetupStep = "register" | "copied" | "ready";

export function ConnectSteps({ client, url, step, setStep, manual, plain, guide, chat, stop }: {
  client: ClientChoice; url: string; step: SetupStep; setStep(step: SetupStep): void; plain: boolean;
  manual(): void; guide(): void; chat(): void; stop: React.ReactNode;
}) {
  const ready = step !== "register";
  if (client === "acp") return <div className="flex items-center justify-between gap-2"><Button className="flex-1" onClick={chat}>{t("writing.chatAcp")}</Button>{stop}</div>;
  const setup = client !== "other" && !plain ? clientSetup(client, url, "unix") : undefined;
  const config = setup?.config;
  const code = client === "vscode";
  return <>
    {plain ? <><p className="text-xs text-destructive">{t("mcp.warning")}</p><Address url={url}/><Button onClick={manual}>{t("writing.token")}</Button></> :
      !ready && config ? <>
        <p className="text-[13px] leading-relaxed text-pretty text-muted-foreground">{t(setup.configHint)}</p>
        <Button onClick={() => void copy(config, () => setStep("copied"))}>
          <Copy/>{t("mcp.copyConfig")}
        </Button>
        <Button size="xs" variant="ghost" onClick={() => setStep("ready")}>{t("mcp.already")}</Button>
      </> : <>
        {step === "copied" && <p className="flex items-start gap-2 text-xs"><Check size={15} className="shrink-0"/>
          {code ? t("mcp.pasteConfig") : t("writing.copied")}</p>}
        <p className="text-sm leading-relaxed">{t(code ? "mcp.vscodeWait" : "mcp.oauthLogin")}</p>
        {!ready && (setup?.register ? <Button onClick={guide}>{t("mcp.setupGuide")}</Button> :
          <Button onClick={() => void copy(url)}><Copy/>{t("writing.url")}</Button>)}
      </>}
    <Collapsible className="border-t pt-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <CollapsibleTrigger className="group flex items-center gap-1.5 rounded-md py-1.5 text-xs text-muted-foreground hover:text-foreground">
          <CircleHelp size={14}/>{t("mcp.help")}<ChevronDown size={14} className="group-data-[state=open]:rotate-180"/>
        </CollapsibleTrigger>
        {stop}
      </div>
      <CollapsibleContent className="grid min-w-0 gap-2 pt-3">
        {!plain && <Address url={url}/>}
        {code && !plain && <p className="text-xs text-muted-foreground">{t("mcp.oauthNote")}</p>}
        {ready && config && <Button variant="outline" size="sm" onClick={() => setStep("register")}>{t("mcp.reconfigure")}</Button>}
        <Button size="sm" variant="ghost" onClick={guide}>{t("mcp.guide")}</Button>
        {!plain && <Button size="sm" variant="ghost" onClick={manual}>{t("writing.token")}</Button>}
      </CollapsibleContent>
    </Collapsible>
  </>;
}

export function ConnectionDetails({ status, guide, change, disabled }: {
  status: McpStatus; guide(): void; change(): void; disabled: boolean;
}) {
  return <Collapsible className="border-t pt-2">
    <CollapsibleTrigger className="group flex w-full items-center justify-between text-xs text-muted-foreground hover:text-foreground">
      {t("mcp.details")}<ChevronDown className="size-4 group-data-[state=open]:rotate-180"/>
    </CollapsibleTrigger>
    <CollapsibleContent className="grid min-w-0 gap-2 pt-3">
      {status.peer && <PeerDetails peer={status.peer}/>}
      {status.peer?.kind === "manual" && supportsOAuth(status.url) &&
        <p className="text-xs text-muted-foreground">{t("mcp.manualOAuth")}</p>}
      <Address url={status.url}/>
      <Button size="sm" variant="outline" disabled={disabled} onClick={change}>{t("mcp.switch")}</Button>
      {disabled && <p className="text-xs text-muted-foreground">{t("mcp.draft")}</p>}
      <Button size="xs" variant="link" onClick={guide}>{t("mcp.guide")}</Button>
    </CollapsibleContent>
  </Collapsible>;
}
