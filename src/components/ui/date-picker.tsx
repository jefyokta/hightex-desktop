import * as React from "react";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldLabel } from "@/components/ui/field";
import { t } from "@/utils/lang";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
interface Props {
  date?: Date;
  setDate: (date?: Date) => any;
  label: string;
  disabled?: boolean;
}
export function DatePickerInput({ date, setDate, label, disabled }: Props) {
  const [open, setOpen] = React.useState(false);
  const id = label.toLowerCase().replace(" ", "-");

  return (
    <Field>
      <FieldLabel className="text-xs text-muted-foreground" htmlFor={id}>
        {label}
      </FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            id={id}
            disabled={disabled}
            className="justify-start font-normal w-full"
          >
            {date ? date.toLocaleDateString("id-ID") : disabled ? t("forms.data_not_set") : t("editor.expandable.setting.select_date")}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto overflow-hidden p-0" align="start">
          <Calendar
            mode="single"
            selected={date}
            defaultMonth={date}
            captionLayout="dropdown"
            onSelect={(date) => {
              setDate(date);
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </Field>
  );
}
