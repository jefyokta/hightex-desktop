import { PropsWithChildren, ReactElement } from "react";

export const TabHeader: React.FC<
  PropsWithChildren & { title: string; desc?: string | ReactElement }
> = ({ children, title, desc }) => {
  return (
    <header className="shrink-0 px-4 pt-1 pb-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {children}
      </div>
      {desc && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground [overflow-wrap:anywhere]">{desc}</p>}
    </header>
  );
};
