import { useEffect, useState } from "react";
import { TabHeader } from "./components/tab-header";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { Document } from "@/editor/document";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { isStaticVar } from "@/utils/is-static-var";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { t } from "@/utils/lang";
import { Manager } from "@/editor/manager";

export const VariableTab = () => {
  const [vars, setVars] = useState<Variable[]>([]);
  const [loading, setLoading] = useState(true);

  const [creating, setCreating] = useState(false);
  const [newLine, setNewLine] = useState("");

  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const db = HighTexDB.getInstance();

  const load = async () => {
    if (!Document.instance) return;

    setLoading(true);
    const data = await db.getVarsOnlyOn(Document.instance.id);
    setVars(data);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const parseLine = (line: string) => {
    const idx = line.indexOf("=");
    if (idx === -1) return null;

    const name = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();

    if (!name) return null;

    return { name, value };
  };

  const saveCreate = async () => {
    const parsed = parseLine(newLine);
    if (!parsed) return;

    if (isStaticVar(parsed.name))
      throw new ShouldNotified({
        message: t("error.var.create_failed"),
        description: t("error.var.create_failed_desc", { name: parsed.name }),
      });

    await db.setVar(parsed.name, parsed.value, Document.instance!.id);
    Manager.app.dispatch("var:updated", parsed);

    setNewLine("");
    setCreating(false);
    await load();
  };

  const saveEdit = async (name: string) => {
    if (isStaticVar(name))
      throw new ShouldNotified(t("error.var.name_conflict"));

    await db.setVar(name, draft, Document.instance!.id);
    Manager.app.dispatch("var:updated", { name, value: draft });

    setEditing(null);
    await load();
  };

  const remove = async (name: string) => {
    if (isStaticVar(name)) throw new ShouldNotified(t("error.var.common"));

    await db.deleteVar(name, Document.instance!.id);
    Manager.app.dispatch("var:updated", { name, value: "" });

    await load();
  };

  const sortedVars = [...vars].sort((a, b) => {
    const aStatic = isStaticVar(a.name);
    const bStatic = isStaticVar(b.name);

    if (aStatic && !bStatic) return -1;
    if (!aStatic && bStatic) return 1;

    return a.name.localeCompare(b.name);
  });

  return (
    <TooltipProvider>
      <div data-tour="editor-variables" className="flex h-full min-h-0 flex-col">
        <TabHeader
          title={t("editor.inline.variables_title")}
          desc={t("editor.inline.variables_description")}
        />

        <div className="px-4 pb-3">
          {creating ? (
            <div className="flex items-center gap-2 bg-muted rounded-md px-2 py-1">
              <input
                autoFocus
                value={newLine}
                onChange={(e) => setNewLine(e.target.value.trim())}
                placeholder={t("editor.inline.variable_placeholder")}
                className="min-w-0 flex-1 bg-transparent outline-none text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveCreate();
                  if (e.key === "Escape") {
                    setCreating(false);
                    setNewLine("");
                  }
                }}
              />

              <button onClick={saveCreate} className="text-xs">
                {t("editor.inline.save")}
              </button>
            </div>
          ) : (
            <Button
              onClick={() => setCreating(true)}
              data-create-variable
              className="w-full"
            >
              {t("editor.inline.add_variable")}
            </Button>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-auto overscroll-contain px-3 pb-4 text-sm">
          {loading ? (
            <div className="text-muted-foreground text-xs py-3">
              {t("editor.inline.loading_variables")}
            </div>
          ) : sortedVars.length === 0 ? (
            <div className="text-muted-foreground text-xs py-3">
              {t("editor.inline.no_variables")}
            </div>
          ) : (
            sortedVars.map((v) => {
              const locked = isStaticVar(v.name);
              const isEditing = editing === v.name;

              return (
                <div
                  key={v.name}
                  className="rounded-md px-2 py-2 hover:bg-muted focus-within:bg-muted"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="grid min-w-0 flex-1 gap-0.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="font-medium text-foreground truncate cursor-default">
                            {v.name}
                          </span>
                        </TooltipTrigger>
                        <TooltipContent>{v.name}</TooltipContent>
                      </Tooltip>

                      {isEditing ? (
                        <input
                          autoFocus
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          className="min-w-0 flex-1 bg-transparent outline-none text-foreground"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveEdit(v.name);
                            if (e.key === "Escape") setEditing(null);
                          }}
                        />
                      ) : (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="truncate text-xs text-muted-foreground cursor-default">
                              {v.value || "—"}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>{v.value}</TooltipContent>
                        </Tooltip>
                      )}
                    </div>

                    {!locked && (
                      <div className="flex items-center gap-2 text-xs">
                        {isEditing ? (
                          <button onClick={() => saveEdit(v.name)}>
                            {t("editor.inline.save")}
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setEditing(v.name);
                                setDraft(v.value);
                              }}
                            >
                              {t("editor.inline.edit")}
                            </button>

                            <button
                              onClick={() => remove(v.name)}
                              className="font-medium text-destructive hover:underline"
                            >
                              {t("editor.inline.delete")}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </TooltipProvider>
  );
};
