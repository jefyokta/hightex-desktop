import { format } from "date-fns";
import { id } from "date-fns/locale";

export const formatDate = (date?: Date) => {
  date = date ?? new Date();

  return format(date, "dd MMMM yyyy", { locale: id });
};

export const formatDocumentDate = (date?: Date) =>
  date ? formatDate(date) : "\u00a0";

export const getOrdinalSuffix = (dayStr: string) => {
  const day = parseInt(dayStr, 10);
  if (isNaN(day)) return "";
  if (day > 3 && day < 21) return "th";
  switch (day % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
};
