import { createContext, useContext } from "react";

export const PageHeaderSlotContext = createContext<HTMLElement | null>(null);

export const usePageHeaderSlot = () => useContext(PageHeaderSlotContext);
