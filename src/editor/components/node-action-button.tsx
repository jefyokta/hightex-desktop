import { useAppLanguage } from "@/hooks/use-app-language";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { GripVertical, type LucideIcon } from "lucide-react";
import { t } from "@/utils/lang";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type NodeAction = {
  Icon?: LucideIcon;
  onClick: () => void;
  label: string;
  danger?: boolean;
};

type NodeActionButtonProps = {
  className?: string;
  alwaysVisible?: boolean;
  items?: NodeAction[];
  label?: string;
};

export const NodeActionButton: React.FC<NodeActionButtonProps> = ({
  className,
  alwaysVisible = false,
  items = [],
  label,
}) => {
  useAppLanguage();
  const [open, setOpen] = useState(false);
  if (!items.length) return null;

  return (
    <div
      data-editor-ui
      data-state={open ? "open" : "closed"}
      contentEditable={false}
      className={cn(
        "absolute top-2 right-2 z-20 flex items-center justify-center",
        !alwaysVisible && "editor-hover-controls",
        className,
      )}
    >
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            title={t("editor.inline.node_actions")}
            aria-label={t("editor.inline.node_actions")}
            aria-description={label}
            className="grid size-7 place-items-center rounded-md cursor-pointer text-popover-foreground bg-popover border border-border shadow-sm hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <GripVertical className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={8}
          className="w-max min-w-64 max-w-[calc(100vw-1rem)] font-sans"
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <DropdownMenuLabel>
            {label ?? t("editor.inline.options")}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {items.map(({ Icon, onClick, label, danger }) => (
            <DropdownMenuItem
              key={label}
              onSelect={onClick}
              variant={danger ? "destructive" : "default"}
              className="gap-2 px-2 py-2"
            >
              {Icon && <Icon className="size-4" />}
              <span>{label}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
