import { useIPC } from "@/hooks/use-ipc";
import { toast } from "sonner";
import { t } from "@/utils/lang";
import { useState } from "react";
import { useLogoutModal } from "../context/logout-modal-context";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";

export const LogoutModal = () => {
  const { logoutOpen, closeLogout } = useLogoutModal();
  const [loading, setLoading] = useState(false);

  const handleLogout = async () => {
    if (loading) return;
    setLoading(true);

    try {
      const result = await useIPC("session").session.logout();
      if (!result.revoked) toast.warning(t("desktop_auth.logout_unconfirmed"));
      closeLogout();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={logoutOpen}
      onOpenChange={(open) => {
        if (!open) closeLogout();
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("desktop_auth.logout_title")}</DialogTitle>
          <DialogDescription>
            {t("desktop_auth.logout_description")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={loading}
            onClick={closeLogout}
          >
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={loading}
            onClick={() => void handleLogout()}
          >
            {loading ? t("desktop_auth.logging_out") : t("common.logout")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
