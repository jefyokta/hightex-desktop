import type { ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { ErrorProvider } from "@/context/error-context";
import { UserProvider } from "@/context/user-context";
import { AuthModalProvider } from "@/context/auth-modal-context";
import { LogoutModalProvider } from "@/context/logout-modal-context";
import { ConfirmProvider } from "@/context/confrim-context";
import { AskProvider } from "@/context/ask-context";
import { MultiSelectProvider } from "@/context/multi-select-context";
import { LoginModal } from "@/components/login-modal";
import { WorkspaceWelcomeDialog } from "@/components/workspace-welcome-dialog";
import { WorkspaceAccessGuard } from "@/components/workspace-access-guard";
import { ExternalReferenceDialog } from "@/components/citation/external-reference-dialog";
import { ErrorSlave } from "@/slaves/error";
import { OpenFileSlave } from "@/slaves/open-file";
import { CliDocumentsSlave } from "@/slaves/cli-documents";
import { WindowTitleSlave } from "@/slaves/window-title";
import { UpdaterStatusListener } from "@/components/updater-status-listener";
import { useIPC } from "@/hooks/use-ipc";

export function ApplicationProviders({
  theme,
  children,
}: {
  theme: "light" | "dark" | "system";
  children: ReactNode;
}) {
  const isEditorWindow = Boolean(
    useIPC("application").application?.editorDocumentId,
  );

  return (
    <ErrorProvider>
      <ConfirmProvider>
        <AskProvider>
          <MultiSelectProvider>
            <WindowTitleSlave />
            <OpenFileSlave />
            <CliDocumentsSlave />
            <UpdaterStatusListener />
            <TooltipProvider>
              <UserProvider>
                <AuthModalProvider>
                  <LogoutModalProvider>
                    <ErrorSlave />
                    <LoginModal />
                    <WorkspaceWelcomeDialog />
                    <WorkspaceAccessGuard>
                      {!isEditorWindow && <ExternalReferenceDialog />}
                      {children}
                    </WorkspaceAccessGuard>
                  </LogoutModalProvider>
                </AuthModalProvider>
              </UserProvider>
              <Toaster
                position="bottom-right"
                theme={theme}
                richColors
                className="flex justify-between toasta"
              />
            </TooltipProvider>
          </MultiSelectProvider>
        </AskProvider>
      </ConfirmProvider>
    </ErrorProvider>
  );
}
