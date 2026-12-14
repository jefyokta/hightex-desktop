import { useIPC } from "@/hooks/use-ipc";
import { useAppLanguage } from "@/hooks/use-app-language";
import { Page } from "@/components/dashboard/page";
import { EmptyState } from "@/components/dashboard/empty-state";
import { useEffect, useMemo, useState } from "react";
import {
  Check,
  FileText,
  Play,
  Radio,
  Search,
} from "lucide-react";
import { HighTexDB } from "@/editor/storage/hightex-db";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/animate-ui/components/buttons/copy";
import { useNavigate } from "react-router-dom";
import { sharingTypeLabel } from "@/utils/sharing-labels";
import { RoleBadge } from "@/components/sharing/role-bage";
import { ShouldNotifiedWithNativeComponent } from "@/exception/interfaces/should-notified-with-native-component";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { connectToHost } from "@/utils/sharing";
import { ShouldNotified } from "@/exception/interfaces/should-notified";
import { toast } from "sonner";
import { t, type LocaleKey } from "@/utils/lang";
import { ParsedItalic } from "@/utils/parse-italic";
import { cn } from "@/lib/utils";

const sharingType: { type: SharingType; key: LocaleKey }[] = [
  {
    type: "advising",
    key: "present.type_advising",
  },
  {
    type: "proposalSeminar",
    key: "present.type_proposal_seminar",
  },
  {
    type: "finalDefense",
    key: "present.type_final_defense",
  },
];

const JoinSessionButton = () => {
  const [invitation, setInvitation] = useState("");
  const nav = useNavigate();

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          {t("present.join")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("present.join_session")}</DialogTitle>
          <DialogDescription>
            {t("present.join_description")}
          </DialogDescription>
        </DialogHeader>
        <Input
          value={invitation}
          onChange={(e) => setInvitation(e.target.value)}
          placeholder={t("present.invitation_code")}
        />
        <Button
          onClick={async () => {
            const id = toast.loading(t("present.loading"));
            try {
              const inv = await connectToHost(invitation);

              nav(`/share/${inv.ip}/${inv.port}/${inv.code ?? ""}`);
            } catch (error) {
              throw new ShouldNotified({
                description: String(error),
                message: t("present.join_failed"),
              });
            } finally {
              toast.dismiss(id);
              setInvitation("");
            }
          }}
        >
          {t("present.join")}
        </Button>
      </DialogContent>
    </Dialog>
  );
};

export const Present = () => {
  useAppLanguage();
  const [docs, setDocs] = useState<HighTexDocument[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [type, setType] = useState<SharingType>();
  const [query, setQuery] = useState("");
  const [starting, setStarting] = useState(false);

  const [activeSession, setActiveSession] = useState<
    SharingInformation | undefined
  >();

  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    let mounted = true;

    useIPC("sharing")
      .sharing.info()
      .then((info) => {
        if (!mounted) return;

        if (info) {
          setActiveSession(info);
        }
      })
      .finally(() => {
        if (mounted) {
          setInitialized(true);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (activeSession) {
      return;
    }

    HighTexDB.getMainDocuments().then(setDocs);
  }, [activeSession]);

  useEffect(() => {
    if (activeSession) {
      return;
    }

    useIPC("hightex")
      .hightex.categories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, [activeSession]);

  const selected = docs.find((doc) => doc.id === selectedId) ?? docs[0];
  const visibleDocs = useMemo(() => {
    const needle = query.trim().toLowerCase();

    if (!needle) {
      return docs;
    }

    return docs.filter((doc) => doc.title.toLowerCase().includes(needle));
  }, [docs, query]);

  const start = async () => {
    if (!selected || !type) {
      return;
    }

    try {
      setStarting(true);

      const snapshot = await useIPC("sharing").sharing.html(selected.id);
      const imgs = await HighTexDB.getInstance()
        .images.where("documentId")
        .equals(selected.id)
        .toArray();
      const images = await Promise.all(
        imgs.map(async ({ id, blob }) => {
          const buffer = new Uint8Array(await blob.arrayBuffer());
          return { id, buffer } satisfies SerialableImageRecord;
        }),
      );

      const res = await useIPC("sharing").sharing.start({
        type,
        snapshot,
        images,
        document: { ...selected, profile: undefined },
      });
      if ("message" in res) {
        throw new ShouldNotifiedWithNativeComponent(res.message);
      }

      const info = await useIPC("sharing").sharing.info();

      if (info) {
        setActiveSession(info);
      }
    } finally {
      setStarting(false);
    }
  };

  if (!initialized) {
    return (
      <EmptyState
        compact
        role="status"
        title={t("common.loading")}
      />
    );
  }

  if (activeSession) {
    return (
      <Page
        tone="lime"
        title={t("present.title")}
        description={t("present.session_active")}
        actions={
          <>
            <span className="workspace-highlight text-xs font-medium">{t("sharing.active_session")}</span>
            <JoinSessionButton />
          </>
        }
      >
        <SharingInfo
          session={activeSession}
          onClose={async () => {
            await useIPC("sharing").sharing.stop();
            setActiveSession(await useIPC("sharing").sharing.info());
          }}
        />
      </Page>
    );
  }

  return (
    <Page
      tone="lime"
      title={t("present.title")}
      description={t("present.subtitle")}
      actions={<JoinSessionButton />}
    >
      {docs.length === 0 ? (
        <EmptyState compact title={t("present.no_documents")} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_21rem]">
          <section className="workspace-card p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="workspace-eyebrow">
                  {t("present.pick_document")}
                </p>
                <p className="mt-1.5 text-sm text-muted-foreground">
                  {t("present.documents_ready", { count: docs.length })}
                </p>
              </div>
              <div className="relative min-w-0 flex-1 basis-44">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label={t("present.search_documents")}
                  placeholder={t("present.search_documents")}
                  className="h-9 pl-9"
                />
              </div>
            </div>

            {visibleDocs.length === 0 ? (
              <p className="mt-6 text-sm text-muted-foreground">
                {t("present.no_match")}
              </p>
            ) : (
              <div
                role="group"
                aria-label={t("present.pick_document")}
                className="has-scrollbar mt-3 grid max-h-[32dvh] gap-1 overflow-y-auto p-1 lg:max-h-[max(14rem,calc(100dvh-20rem))]"
              >
                {visibleDocs.map((doc) => {
                  const isSelected = selected?.id === doc.id;
                  const category =
                    categories.find(
                      (item) => String(item.id) === doc.category,
                    )?.name ?? t("sharing.uncategorized");

                  return (
                    <button
                      key={doc.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedId(doc.id)}
                      className={cn(
                        "workspace-list-row flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left",
                        isSelected && "workspace-current",
                      )}
                    >
                      <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center">
                        {isSelected ? <Check className="workspace-highlight size-5" /> : <FileText className="size-4 text-muted-foreground" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] text-muted-foreground">
                          {category}
                        </span>
                        <span className="mt-0.5 line-clamp-2 text-sm leading-snug font-semibold">
                          <ParsedItalic
                            text={doc.title || t("common.untitled_document")}
                          />
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section className="workspace-surface p-4">
            <p className="workspace-eyebrow">{t("present.session_setup")}</p>
            <h2 className="mt-2 line-clamp-2 text-base leading-snug font-semibold">
              {selected ? (
                <ParsedItalic
                  text={selected.title || t("common.untitled_document")}
                />
              ) : (
                t("present.pick_document")
              )}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {selected
                ? (categories.find(
                    (item) => String(item.id) === selected.category,
                  )?.name ?? t("sharing.uncategorized"))
                : t("present.no_documents")}
            </p>

            <div className="mt-3 flex flex-wrap gap-1 lg:grid">
              {sharingType.map((item) => {
                const isChosen = type === item.type;

                return (
                  <button
                    key={item.type}
                    type="button"
                    aria-pressed={isChosen}
                    onClick={() => setType(item.type)}
                    className={cn(
                      "flex grow items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                      isChosen
                        ? "workspace-current font-semibold"
                        : "hover:bg-accent",
                    )}
                  >
                    <span>{t(item.key)}</span>
                    {isChosen && <Check aria-hidden="true" className="workspace-highlight size-4" />}
                  </button>
                );
              })}
            </div>

            <Button
              className="workspace-primary mt-5 w-full"
              disabled={!type || starting || !selected}
              onClick={start}
            >
              {starting ? (
                <Radio className="size-4 animate-pulse" />
              ) : (
                <Play className="size-4" />
              )}
              {starting ? t("sharing.starting") : t("present.start_session")}
            </Button>
            <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
              {t("present.invitation_hint")}
            </p>
          </section>
        </div>
      )}
    </Page>
  );
};

const SharingInfo = ({
  session,
  onClose,
}: {
  session: SharingInformation;
  onClose(): void;
}) => {
  const go = useNavigate();

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px]">
      <section className="workspace-tint p-5 sm:p-6">
        <p className="workspace-highlight workspace-eyebrow flex items-center gap-2">
          {t("sharing.active_session")}
        </p>
        <h2 className="mt-2 text-2xl font-bold tracking-[-0.03em] text-balance">
          <ParsedItalic text={session.document.title} />
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {sharingTypeLabel(session.type)}
        </p>

        <div className="mt-6 rounded-lg bg-background p-4">
          <p className="text-xs text-muted-foreground">
            {t("sharing.address")}
          </p>
          <p className="mt-1 font-mono text-sm">{session.host}</p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            className="workspace-primary"
            onClick={() => {
              return go("/shared");
            }}
          >
            {t("sharing.open")}
          </Button>
          <Button variant="outline" onClick={() => onClose()}>
            {t("sharing.stop")}
          </Button>
        </div>
      </section>

      <section className="workspace-card p-5">
        <div className="flex items-center gap-3">
          <span
            className="grid size-10 place-items-center rounded-xl bg-muted"
            aria-hidden="true"
          >
            <Radio className="size-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">
              {t("sharing.invitation_codes")}
            </h2>
            <p className="text-xs text-muted-foreground">
              {t("sharing.session_type")}: {sharingTypeLabel(session.type)}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {session.guest.map((guest) => (
            <div
              key={guest.code}
              className="flex items-center justify-between rounded-xl bg-muted p-3"
            >
              <RoleBadge role={guest.role} />
              <div className="flex items-center space-x-2">
                <code className="text-xs">{guest.code}</code>
                <CopyButton content={guest._code!} size={"xxs"} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
