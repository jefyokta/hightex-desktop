import { useIPC } from "@/hooks/use-ipc";
import { useEffect, useState } from "react";
import { LoginGate } from "./login-gate";
import { Button } from "./ui/button";
import { ExternalLink, GraduationCap, Users } from "lucide-react";
import { Avatar } from "./avatar";
import { useUser } from "@/hooks/use-user";
import { useOnline } from "@/hooks/use-online";
import { t } from "@/utils/lang";
import { toast } from "sonner";

export function CloudAccountSummary({ email }: { email?: string | null }) {
  const { user } = useUser();
  const userId = user ? String(user.id) : undefined;
  const online = useOnline();
  const [profile, setProfile] = useState<DocumentProfile>();
  const [cached, setCached] = useState<Pick<
    Profile,
    "name" | "nim" | "cv"
  > | null>();
  const [data, setData] = useState<AccountProfileData>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    const refreshProfile = () => {
      void useIPC("profile")
        .profile.get()
        .then((value) => {
          if (alive) setProfile(value);
        })
        .catch(() => undefined);
    };
    refreshProfile();
    const offProfile = useIPC("profile").profile.onChange?.(refreshProfile);
    window.addEventListener("focus", refreshProfile);
    void useIPC("profile")
      .profile.cachedCloud()
      .then((value) => {
        if (alive) setCached(value);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    if (online && userId)
      void useIPC("account")
        .account.load()
        .then((result) => {
          if (!alive) return;
          if (result.ok) setData(result.data);
          else setFailed(true);
        })
        .catch(() => {
          if (alive) setFailed(true);
        });
    return () => {
      alive = false;
      offProfile?.();
      window.removeEventListener("focus", refreshProfile);
    };
  }, [online, userId]);

  const name = data?.name ?? profile?.name ?? cached?.name;
  const nim = data?.nim ?? profile?.nim ?? cached?.nim;
  return (
    <>
      <section className="profile-identity" aria-label={t("account_profile.title")}>
        <Avatar name={name || email || t("profile.title")} size="md" />
        <div className="min-w-0 flex-1 basis-52 wrap-anywhere">
          <p className="text-xs font-medium text-(--workspace-brand)">
            {t("account_profile.title")}
          </p>
          <h2 className="mt-1 text-lg font-semibold leading-snug">
            {name || t("account_profile.unavailable")}
          </h2>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-neutral-300">
            <span>{t("settings.profile.nim.label")} {nim || t("account_profile.unavailable")}</span>
            {email && <span>{email}</span>}
          </div>
        </div>
        {data && (
          <Button
            variant="secondary"
            size="sm"
            className="profile-web-settings"
            disabled={!online || !userId}
            onClick={() => {
              void useIPC("account")
                .account.settings(data.session.sessionId)
                .then((result) => {
                  if (!result.ok)
                    toast.error(t(`account_profile.errors.${result.error}`));
                })
                .catch(() =>
                  toast.error(t("account_profile.errors.request_failed")),
                );
            }}
          >
            {t("account_profile.web_settings")}
            <ExternalLink aria-hidden />
          </Button>
        )}
      </section>
      <div className="space-y-2 text-[13px] leading-relaxed text-muted-foreground">
        <p>{t("account_profile.description")}</p>
        {failed && (
          <p role="alert" className="text-xs text-destructive">
            {t("account_profile.errors.request_failed")}
          </p>
        )}
        {(!online || !userId) && (
          <p className="text-xs text-muted-foreground">{t("profile.cached")}</p>
        )}
        {online && !userId && <LoginGate compact />}
      </div>
      <div className="profile-academics">
        <section>
          <h2><GraduationCap aria-hidden />{t("profile.advisors_title")}</h2>
          <dl>
            <ProfilePerson
              label={t("settings.profile.advisor.name.label")}
              person={{
                name: profile?.advisorName ?? "",
                nip: profile?.advisorNip ?? "",
              }}
            />
            {profile?.secondAdvisor && (
              <ProfilePerson
                label={t("settings.profile.second_advisor.name.label")}
                person={profile.secondAdvisor}
              />
            )}
          </dl>
        </section>
        <section>
          <h2><Users aria-hidden />{t("document_profile.committee_title")}</h2>
          <dl>
            <ProfilePerson
              label={t("editor.expandable.setting.leaded_by")}
              person={profile?.committee?.chair ?? { name: "", nip: "" }}
            />
            <ProfilePerson
              label={t("editor.expandable.setting.primary_examiner_name")}
              person={profile?.committee?.examiner1 ?? { name: "", nip: "" }}
            />
            <ProfilePerson
              label={t("editor.expandable.setting.secondary_examiner_name")}
              person={profile?.committee?.examiner2 ?? { name: "", nip: "" }}
            />
          </dl>
        </section>
      </div>
    </>
  );
}

function ProfilePerson({
  label,
  person,
}: {
  label: string;
  person: AcademicPerson;
}) {
  return (
    <div className="min-w-0 wrap-anywhere">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm font-semibold">
        {person.name || t("account_profile.unavailable")}
      </dd>
      {person.nip && (
        <dd className="mt-1 text-xs text-muted-foreground tabular-nums">
          {t("lecturers.nip_label")} {person.nip}
        </dd>
      )}
    </div>
  );
}
