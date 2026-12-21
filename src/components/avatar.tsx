function initials(name: string): string {
  return name
    .split(" ")
    .map((word) => word[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export const Avatar = ({
  name,
  size = "sm",
  className
}: {
  name: string;
  size?: "sm" | "md";
  className?:string
}) => {
  const dim = size === "md" ? "h-9 w-9 text-xs" : "h-7 w-7 text-[10px]";
  return (
    <div
      className={`workspace-avatar ${dim} rounded-full flex items-center justify-center font-semibold shrink-0 ring-1 bg-secondary text-foreground/80 ring-border ${className && className}`}
    >
      {initials(name)}
    </div>
  );
};
