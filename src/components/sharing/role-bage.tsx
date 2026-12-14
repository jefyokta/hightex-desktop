import { t, type LocaleKey } from "@/utils/lang";

const ROLE_KEYS: Record<SharingParticipantRole, LocaleKey> = {
  host: "sharing.role_host",
  anonymous: "sharing.role_anonymous",
  leader: "sharing.role_leader",
  main_advisor: "sharing.role_main_advisor",
  second_advisor: "sharing.role_second_advisor",
  member_1: "sharing.role_member_1",
  member_2: "sharing.role_member_2",
};

export const roleLabel = (role: SharingParticipantRole) => t(ROLE_KEYS[role]);

export const RoleBadge = ({ role }: { role: SharingParticipantRole }) => {
  const ROLE_BADGE: Record<SharingParticipantRole, string> = {
    host: "bg-primary text-primary-foreground",
    anonymous: "bg-foreground/5 text-muted-foreground",
    leader: "bg-foreground/5 text-foreground",
    main_advisor: "bg-foreground/5 text-muted-foreground",
    second_advisor: "bg-foreground/5 text-muted-foreground",
    member_1: "bg-foreground/5 text-muted-foreground",
    member_2: "bg-foreground/5 text-muted-foreground",
  };

  return (
    <span
      className={`inline-flex items-center text-[10px] px-2 py-1 rounded-md font-medium ${ROLE_BADGE[role]}`}
    >
      {roleLabel(role)}
    </span>
  );
};
