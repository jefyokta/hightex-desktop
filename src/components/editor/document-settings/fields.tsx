import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Disclosure } from "@/components/ui/disclosure";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SettingsSection({
  title,
  children,
  icon: Icon,
}: {
  title: string;
  children: ReactNode;
  icon: LucideIcon;
}) {
  return (
    <Disclosure
      triggerClassName="px-2 py-2.5 hover:bg-muted hover:text-foreground data-[state=open]:bg-muted"
      contentClassName="space-y-3 pt-3 pb-4"
      label={
        <span className="flex items-center gap-2.5">
          <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          {title}
        </span>
      }
    >
      {children}
    </Disclosure>
  );
}

export function SettingsField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange(value: string): void;
}) {
  const id = useId();
  return (
    <div>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        className="mt-1 bg-muted"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
