import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type ListFilterProps<Value extends string> = {
  id?: string;
  label: string;
  tour?: string;
  describedBy?: string;
  className?: string;
  disabled?: boolean;
  value: Value;
  options: { value: Value; label: string }[];
  onChange: (value: Value) => void;
};

export function ListFilter<Value extends string>({
  id,
  label,
  tour,
  describedBy,
  className,
  disabled,
  value,
  options,
  onChange,
}: ListFilterProps<Value>) {
  // Radix reserves an empty value for clearing. Some pickers offer it as a real choice.
  const selected = options.find(option => option.value === value);
  return (
    <Select
      value={selected ? `option:${value}` : ""}
      disabled={disabled}
      onValueChange={next => {
        const option = options.find(item => `option:${item.value}` === next);
        if (option) onChange(option.value);
      }}
    >
      <SelectTrigger
        id={id}
        value={value}
        aria-label={label}
        aria-describedby={describedBy}
        title={selected?.label}
        data-tour={tour}
        className={cn("w-full min-w-0 data-[size=default]:h-9", className)}
      >
        <SelectValue>
          <span className="truncate">{selected?.label}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        position="popper"
        align="start"
        sideOffset={5}
        collisionPadding={12}
        className="workspace-filter-options"
      >
        {options.map(option => (
          <SelectItem key={option.value} value={`option:${option.value}`} className="leading-snug [overflow-wrap:anywhere]">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
