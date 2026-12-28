import { useEffect, useRef, useState } from "react";
import { ChevronDown, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { endpoint, mcpSettings, type McpSettings, type McpState } from "../../../shared/mcp";
import { writingModes, type WritingMode } from "../../../shared/writing";
import { useIPC } from "@/hooks/use-ipc";
import { t } from "@/utils/lang";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ActionDialog, Address, mcpError, OwnerDialog, PeerDetails, type OwnerAction } from "@/mcp/access";
import { ConnectionGuide } from "@/mcp/connection-guide";
import { clients, type ClientId } from "@/mcp/client-setup";
import { SettingSwitch } from "./setting-switch";

function More({ title, children }: { title: string; children: React.ReactNode }) {
  return <Collapsible className="min-w-0">
    <CollapsibleTrigger className="group flex w-full items-center justify-between py-1 text-sm font-medium">
      {title}<ChevronDown className="size-4 text-muted-foreground group-data-[state=open]:rotate-180"/>
    </CollapsibleTrigger>
    <CollapsibleContent className="grid min-w-0 gap-3 pt-3">{children}</CollapsibleContent>
  </Collapsible>;
}

export function McpSettingsSection({ guideKey }: { guideKey?: string }) {
  const guide = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const api = useIPC("writing").writing;
  const [state, setState] = useState<McpState>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<McpSettings>();
  const [owner, setOwner] = useState<OwnerAction>();
  const [confirm, setConfirm] = useState<{ action: "save"; session?: string } | { action: "generate" | "import" }>();
  const [client, setClient] = useState<ClientId>("codex");
  const load = () => api.state().then(next => { setState(next); setError(""); })
    .catch(cause => setError(mcpError(cause)));
  useEffect(() => {
    if (!api?.state) return;
    void load();
    return api.onStatus(() => void load());
  }, [api]);

  const loaded = !!state;
  useEffect(() => {
    if (!guideKey || !loaded) return;
    if (state?.client && state.client in clients) setClient(state.client as ClientId);
    setExpanded(true);
    const frame = requestAnimationFrame(() => guide.current?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [guideKey, loaded, state?.client]);

  if (!api?.state) return null;
  if (!state) return <Card><CardContent role="status">{error || t("mcp.loading")}
    {error && <Button onClick={load}>{t("mcp.retry")}</Button>}
  </CardContent></Card>;
  const { active, history, certificate } = state;
  const values = edit ?? state.settings;
  const change = (patch: Partial<McpSettings>) => setEdit({ ...values, ...patch });
  const insecure = !!values.lan && !values.lanHttps;
  const valid = mcpSettings.safeParse(values).success;
  const perform = async (action: Parameters<typeof api.update>[0]) => {
    setBusy(true);
    try {
      await api.update(action);
      if (action.type === "configure") { setEdit(undefined); toast.success(t("mcp.saved")); }
      setConfirm(undefined);
      await load();
    } catch (cause) {
      setConfirm(undefined);
      setError(mcpError(cause));
    } finally { setBusy(false); }
  };
  const save = (confirmed?: string) => perform({ type: "configure", settings: values, confirmed, insecure });
  const selected = state.interfaces.findIndex(a => a.ip === values.lan?.ip && a.name === values.lan.name);
  const actionClass = "flex flex-wrap items-center gap-2";
  const note = "text-xs leading-relaxed text-muted-foreground";
  const select = "h-9 w-full min-w-0 truncate rounded-md border border-input bg-background px-2 text-sm";
  return <Card>
    <CardHeader><CardTitle>MCP</CardTitle><CardDescription>{t("mcp.description")}</CardDescription></CardHeader>
    <CardContent className="@container min-w-0 divide-y text-sm wrap-anywhere">
      {error && <p role="alert" className="pb-3 text-destructive">{error}</p>}
      <fieldset disabled={busy} className="grid min-w-0 gap-4 pb-5">
        <legend className="mb-3 font-medium">{t("mcp.connection")}</legend>
        <div className="grid min-w-0 gap-1.5 @lg:grid-cols-[1fr_minmax(14rem,52%)] @lg:items-center">
          <label htmlFor="mcp-interface">{t("mcp.interface")}</label>
          <div className="flex min-w-0 items-center gap-2">
            <select id="mcp-interface" className={select} value={values.lan && selected === -1 ? -2 : selected}
              onChange={e => change({ lan: state.interfaces[Number(e.target.value)] ?? null })}>
              <option value={-1}>{t("mcp.device")}</option>
              {values.lan && selected < 0 && <option disabled value={-2}>{values.lan.name} · {values.lan.ip}</option>}
              {state.interfaces.map(({ name, ip }, i) => <option key={name + ip} value={i}>{name} · {ip}</option>)}
            </select>
            <Button size="icon" variant="outline" title={t("mcp.refresh")} aria-label={t("mcp.refresh")} onClick={load}><RefreshCw/></Button>
          </div>
        </div>
        {state.networkChanged && <p role="alert" className="text-destructive">{t("mcp.network")}</p>}
        <SettingSwitch label={t(values.lan ? "mcp.lanHttps" : "mcp.localHttps")}
          value={values.lan ? values.lanHttps : values.localHttps}
          onChange={on => change(values.lan ? { lanHttps: on } : { localHttps: on })}/>
        {insecure && <p className="text-destructive">{t("mcp.warning")}</p>}
        <label className="grid min-w-0 gap-1.5 @lg:grid-cols-[1fr_minmax(14rem,52%)] @lg:items-center">{t("mcp.mode")}
          <select className={select} value={values.mode} onChange={e => change({ mode: e.target.value as WritingMode })}>
            {writingModes.map(m => <option key={m} value={m}>{t(`writing.${m}`)}</option>)}
          </select>
        </label>
        <More title={t("mcp.advanced")}><div className="grid gap-3 @sm:grid-cols-2">
          {(["httpPort", "httpsPort", "idleMinutes", "maxMinutes"] as const).map(key =>
            <label key={key} className="grid gap-1.5">{t(`mcp.${key}`)}
              <Input type="number" value={values[key] || ""} onChange={e => change({ [key]: Number(e.target.value) })}/>
            </label>)}
        </div></More>
        {!valid && <p role="alert" className="text-destructive">{t("mcp.invalid")}</p>}
        {(edit || state.networkChanged) && <div className="flex flex-wrap items-center justify-end gap-2">
          {edit && <Button variant="ghost" onClick={() => setEdit(undefined)}>{t("common.cancel")}</Button>}
          <Button className="workspace-primary" disabled={!valid || (!!values.lan && selected < 0)}
            onClick={() => active || insecure ? setConfirm({ action: "save", session: active?.session }) : void save()}>{t("mcp.save")}</Button>
        </div>}
        <More title={t("mcp.details")}><Address url={active?.url ?? endpoint(state.settings)}/></More>
      </fieldset>
      <section className="grid min-w-0 gap-3 py-5">
        <h3 className="font-medium">{t("mcp.security")}</h3>
        <p className={note}>{t("mcp.mandatory")} {state.cloud && t("mcp.cloud")}</p>
        <div className={actionClass}>
          {!state.cloud && (state.configured ? <>
            <Button variant="outline" size="sm" onClick={() => setOwner("change")}>{t("mcp.change")}</Button>
            <Button variant="ghost" size="sm" onClick={() => setOwner("recover")}>{t("mcp.recover")}</Button>
          </> : <Button size="sm" onClick={() => setOwner("setup")}>{t("mcp.setup")}</Button>)}
          {state.configured && (state.available || state.native) &&
            <Button variant="outline" size="sm" onClick={() => setOwner(state.native ? "disable" : "enable")}>
              {t(state.native ? "mcp.disable" : "mcp.enable")}
            </Button>}
        </div>
        {!state.available && <p className={note}>{t("mcp.fallback")}</p>}
        <More title={t("mcp.certificate")}>
        <p className={note}>{t("mcp.trust")}</p>
        {certificate && <div className="grid gap-1">{t("mcp.expires", { date: new Date(certificate.expires).toLocaleDateString() })}
          <code className="select-text text-xs break-all">{certificate.fingerprint}</code></div>}
        <div className={actionClass}>
          {(["generate", "import", "export"] as const).map(action =>
            <Button key={action} variant="outline" size="sm" disabled={busy || (action === "export" ? !certificate : !!active)}
              onClick={() => certificate && action !== "export" ? setConfirm({ action }) : void perform({ type: "certificate", action })}>
              {t(`mcp.${action}`)}
            </Button>)}
        </div>
        </More>
      </section>
      <section className="grid gap-3 py-5">
        <h3 className="font-medium">{t("mcp.active")}</h3>
        {active ? <>
          {active.peer ? <PeerDetails peer={active.peer}/> : t("mcp.waiting")}
          <p>{t(`writing.${active.mode}`)} · {active.url}</p>
          {state.settings.lan && !state.settings.lanHttps && <strong className="text-destructive">{t("mcp.plain")}</strong>}
          <Button variant="destructive" className="w-fit" onClick={() => perform({ type: "revoke", session: active.session })}>
            {t("mcp.revoke")}
          </Button>
        </> : <p className={note}>{t("mcp.empty")}</p>}
      </section>
      <section className="grid gap-3 py-5">
        <More title={t("mcp.history")}><div className={actionClass}>
          {!!history.length && <Button size="sm" variant="ghost" onClick={() => perform({ type: "clear" })}>{t("mcp.clear")}</Button>}
        </div>
        {history.length ? <ol className="max-h-72 divide-y overflow-auto">
          {history.map((item, i) => <li key={i} className="flex flex-wrap justify-between gap-2 py-3">
            <PeerDetails peer={item}/>
            <div className={note}>{new Date(item.at).toLocaleString()} · {t(`mcp.${item.result}`)}
              <p>{t(`writing.${item.mode}`)} · {item.url}</p></div>
          </li>)}
        </ol> : <p className={note}>{t("mcp.noHistory")}</p>}</More>
      </section>
      <div ref={guide} className="min-w-0 scroll-mt-20 pt-4 lg:scroll-mt-5">
        <Collapsible open={expanded} onOpenChange={setExpanded}>
          <CollapsibleTrigger className="group flex w-full items-center justify-between font-medium">
            {t("mcp.guide")}<ChevronDown className="size-4 group-data-[state=open]:rotate-180"/>
          </CollapsibleTrigger>
          <CollapsibleContent className="min-w-0">
            <p className="my-4 text-sm leading-relaxed">{t("mcp.instructions")}</p>
            <ConnectionGuide key={active?.session + "/" + active?.peer?.kind} connection={{ url: active?.url ?? endpoint(state.settings), manual: active?.peer?.kind === "manual" }} client={client}
              mode={active?.mode ?? state.settings.mode} onClientChange={setClient}/>
          </CollapsibleContent>
        </Collapsible>
      </div>
    </CardContent>
    {owner && <OwnerDialog action={owner} state={state} close={saved => { setOwner(undefined); if (saved) void load(); }}/>}
    {confirm && <ActionDialog title={t(`mcp.${confirm.action}`)} submit={t(`mcp.${confirm.action}`)}
      description={confirm.action === "save" ? [confirm.session && t("mcp.confirmStop"), insecure && t("mcp.warning")].filter(Boolean).join(" ") : t("mcp.replace")}
      close={() => setConfirm(undefined)} run={() => confirm.action === "save" ? save(confirm.session) : perform({ type: "certificate", action: confirm.action })}/>}
  </Card>;
}
