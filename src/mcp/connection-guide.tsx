import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, KeyRound, LockKeyhole, MessageSquareText, PenLine, Plug, Radio } from "lucide-react";
import type { WritingConnection, WritingMode } from "../../shared/writing";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { t } from "@/utils/lang";
import { clients, clientSetup, type ClientId, type Shell } from "./client-setup";
import { copy, CopyAction } from "./copy-action";
import "@/css/mcp-popup.css";

type GuideItemProps = {
  marker: ReactNode;
  label: string;
  hint: string;
  action: string;
  value: string;
};

function GuideItem({ marker, label, hint, action, value }: GuideItemProps) {
  return <Collapsible asChild>
    <li className="mcp-step">
      <span className="mcp-marker">{marker}</span>
      <CollapsibleTrigger className="group flex items-center gap-1 rounded text-left font-medium">
        {label}<ChevronDown className="size-3.5 shrink-0 text-muted-foreground group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CopyAction placement="guide" action={action} value={value} />
      <p>{hint}</p>
      <CollapsibleContent className="col-span-full min-w-0">
        <pre className="has-scrollbar mt-1 max-h-40 select-text overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
          {value}
        </pre>
      </CollapsibleContent>
    </li>
  </Collapsible>;
}

function AgentPrompts({ mode }: { mode: WritingMode }) {
  return <ul className="mcp-steps">
    <GuideItem marker={<Radio />} label={t("writing.test")} hint={t("writing.testHint")}
      action={t("writing.copyPrompt")} value={t("writing.testPrompt")} />
    <GuideItem marker={<MessageSquareText />} label={t("writing.chatMcp")} hint={t("writing.promptHint")}
      action={t("writing.copyChat")} value={t("writing.chatPrompt")} />
    <GuideItem marker={<PenLine />} label={t("writing.agentGuide")} hint={t(`writing.${mode}Hint`)}
      action={t("writing.copyGuide")} value={t(mode === "interactive" ? "writing.agentPrompt" : `writing.${mode}Prompt`)} />
  </ul>;
}

type ConnectionProps = {
  mode?: WritingMode;
  connection: WritingConnection;
  client: ClientId;
  onClientChange(id: ClientId): void;
  revisions?: ReactNode;
  reviewing?: boolean;
};

function ConnectionSteps({ connection, client, onClientChange, shell, setShell }: ConnectionProps & {
  shell: Shell;
  setShell(shell: Shell): void;
}) {
  const setup = clientSetup(client, connection.url, shell);
  return <>
    <div className="mcp-options">
      <div>
        <span>{t("writing.client")}</span>
        <Select value={client} onValueChange={id => onClientChange(id as ClientId)}>
          <SelectTrigger aria-label={t("writing.client")}><SelectValue /></SelectTrigger>
          <SelectContent position="popper">
            {Object.entries(clients).map(([id, name]) => <SelectItem value={id} key={id}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {setup.launch && <div>
        <span>{t("writing.shell")}</span>
        <Select value={shell} onValueChange={value => setShell(value as Shell)}>
          <SelectTrigger aria-label={t("writing.shell")}><SelectValue /></SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="unix">Bash / Zsh</SelectItem>
            <SelectItem value="powershell">PowerShell</SelectItem>
          </SelectContent>
        </Select>
      </div>}
    </div>
    <ol key={client} className="mcp-steps">
      {setup.register && <GuideItem marker={1} label={t("writing.register")} action={t("writing.copySetup")}
        value={setup.register} hint={t(client === "claude" ? "writing.localScope" : "writing.userScope")} />}
      {setup.config && <GuideItem marker={1} label={t("writing.configure")} action={t("writing.copyJson")}
        value={setup.config} hint={t(setup.configHint)} />}
      {setup.launch && <GuideItem marker={2} label={t("writing.launch")} action={t("writing.copyLaunch")}
        value={setup.launch} hint={t(setup.launchHint ?? "writing.launchHint")} />}
      <li className="mcp-step">
        <span className="mcp-marker">{setup.launch ? 3 : 2}</span>
        <strong className="font-medium">{t("writing.enterToken")}</strong>
        <Button type="button" size="xs" onClick={() => void copy(connection.token)}>
          <KeyRound />{t("writing.token")}
        </Button>
        <p>{t(setup.launch ? "writing.tokenPrompt" : "writing.vscodePrompt")}</p>
      </li>
    </ol>
    <p className="mcp-note"><LockKeyhole />{t("writing.session")}</p>
  </>;
}

export function ConnectionGuide(props: ConnectionProps) {
  const [shell, setShell] = useState<Shell>(() => /^Win/i.test(navigator.platform) ? "powershell" : "unix");
  const [tab, setTab] = useState(props.reviewing ? "revisions" : "connect");
  useEffect(() => {
    if (props.reviewing) setTab("revisions");
  }, [props.reviewing]);
  return <Tabs value={tab} onValueChange={setTab} className="min-h-0 gap-0">
    <TabsList variant="line" className="mcp-tabs" aria-label={t("writing.title")}>
      <TabsTrigger value="connect"><Plug />{t("writing.connect")}</TabsTrigger>
      <TabsTrigger value="prompts"><MessageSquareText />{t("writing.prompts")}</TabsTrigger>
      {props.revisions && <TabsTrigger value="revisions">{t("writing.revisions")}</TabsTrigger>}
    </TabsList>
    <TabsContent value="connect" className="mcp-tab-panel has-scrollbar">
      <ConnectionSteps {...props} shell={shell} setShell={setShell} />
    </TabsContent>
    <TabsContent value="prompts" className="mcp-tab-panel has-scrollbar">
      <AgentPrompts mode={props.mode ?? "interactive"} />
    </TabsContent>
    {props.revisions && <TabsContent value="revisions" className="mcp-tab-panel has-scrollbar">
      {props.revisions}
    </TabsContent>}
  </Tabs>;
}
