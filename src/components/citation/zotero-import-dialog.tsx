import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { t } from "@/utils/lang";
import { Checkbox } from "@/components/ui/checkbox";
import type { useZoteroImport } from "@/hooks/use-zotero-import";
import { useDialogViewport } from "@/hooks/use-dialog-viewport";
import { Input } from "@/components/ui/input";

type Props = { importer: ReturnType<typeof useZoteroImport> };

export const ZoteroImportDialog = ({ importer }: Props) => {
  const viewport = useDialogViewport();
  const {
    open,
    items,
    loading,
    importing,
    connected,
    selected,
    toggleSelect,
    clear,
    selectAll,
    refreshConnection,
    importSelected,
  } = importer;
  return (
    <Dialog open={open} onOpenChange={importer.onOpenChange}>
      <DialogContent
        showCloseButton
        style={viewport}
        className="flex h-[85dvh] w-[calc(100%-2rem)] max-w-3xl! flex-col gap-0 overflow-hidden p-0"
      >
        <DialogHeader className="shrink-0 px-5 pt-5 pr-14">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-44 flex-1">
              <DialogTitle>
                {t("citation.zotero.title")}
              </DialogTitle>

              <DialogDescription className="mt-1">
                {t("citation.zotero.description")}
              </DialogDescription>
            </div>

            <Badge
              variant={connected ? "default" : "destructive"}
              className="mt-1"
            >
              {connected === null
                ? t("citation.zotero.checking")
                : connected
                  ? t("citation.zotero.connected")
                  : t("citation.zotero.disconnected")}
            </Badge>
          </div>
        </DialogHeader>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 px-5 pt-4">
          <div className="text-sm text-muted-foreground">
            {t("citation.zotero.local_api")}
          </div>

          <div className="flex flex-wrap gap-2">
            {selected.length > 0 && (
              <Button
                onClick={() => clear()}
                variant="secondary"
                size="sm"
                disabled={importing}
              >
                {t("citation.zotero.deselect_all")}
              </Button>
            )}

            {items.length > 0 && selected.length !== items.length && (
              <Button onClick={selectAll} size="sm" disabled={importing}>
                {t("citation.zotero.select_all")}
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              disabled={loading || importing}
              onClick={refreshConnection}
            >
              {loading
                ? t("citation.zotero.refreshing")
                : t("citation.zotero.refresh")}
            </Button>
          </div>
        </div>

        <div className="px-5 pt-3">
          <Input
            type="search"
            value={importer.query}
            disabled={importing}
            onChange={(event) => importer.setQuery(event.target.value)}
            aria-label={t("citation.search_hint")}
            placeholder={t("citation.search_hint")}
          />
          {(importer.searching || importer.searchUnavailable) && (
            <p role="status" className="mt-2 text-xs text-muted-foreground">
              {t(
                importer.searchUnavailable
                  ? "citation.zotero.search_unavailable"
                  : "citation.zotero.loading",
              )}
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-hidden px-5 py-3">
          <div className="flex h-full flex-col rounded-xl bg-muted p-2">
            <div className="hidden shrink-0 grid-cols-[minmax(0,1fr)_7rem_5rem_1.25rem] gap-3 px-3 py-2 text-xs font-medium text-muted-foreground sm:grid">
              <div>{t("citation.zotero.title_column")}</div>
              <div>{t("citation.zotero.type_column")}</div>
              <div>{t("citation.zotero.year_column")}</div>
              <div />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {loading ? (
                <div className="p-6 text-sm text-muted-foreground">
                  {t("citation.zotero.loading")}
                </div>
              ) : items.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  {t("citation.zotero.empty")}
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.key}
                    className="grid grid-cols-[minmax(0,1fr)_1.25rem] items-center gap-x-3 gap-y-1 rounded-lg p-3 transition-colors hover:bg-background has-[[aria-checked=true]]:bg-background sm:grid-cols-[minmax(0,1fr)_7rem_5rem_1.25rem]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium [overflow-wrap:anywhere]">
                        {item.title || item.key}
                      </div>
                      <div className="mt-1 truncate font-mono text-xs text-muted-foreground">
                        {item.key}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground sm:contents">
                      <span className="[overflow-wrap:anywhere]">{item.itemType ?? t("citation.zotero.reference")}</span>
                      <span className="[overflow-wrap:anywhere]">{item.date || "—"}</span>
                    </div>
                    <div className="col-start-2 row-start-1 flex justify-end sm:col-start-4">
                      <Checkbox
                        checked={selected.includes(item.key)}
                        disabled={importing}
                        aria-label={item.title || item.key}
                        onCheckedChange={() => toggleSelect(item.key)}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="m-0 shrink-0 flex-row flex-wrap justify-end border-0 bg-transparent px-5 pt-1 pb-5">
          <Button
            variant="outline"
            onClick={() => importer.onOpenChange(false)}
            disabled={importing}
          >
            {t("common.cancel")}
          </Button>

          <Button
            className="workspace-primary"
            onClick={importSelected}
            disabled={loading || importing || selected.length === 0}
            aria-busy={importing}
          >
            {t("citation.zotero.import_selected")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
