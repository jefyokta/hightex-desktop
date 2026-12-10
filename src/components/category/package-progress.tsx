import { t } from "@/utils/lang";

export function CategoryPackageTransfer({ progress }: { progress: CategoryPackageProgress }) {
  const version = progress.identity.resourceVersion;
  const label = t(progress.verifying ? "category_page.verifying" : "category_page.downloading", { version });

  return (
    <div className="w-full space-y-2 text-left">
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-sm font-medium">{label}</p>
        {progress.percent !== undefined && (
          <span aria-hidden="true" className="text-xs tabular-nums text-muted-foreground">{progress.percent}%</span>
        )}
      </div>
      {progress.percent !== undefined && (
        <progress
          className="block h-1.5 w-full appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-foreground"
          aria-label={label}
          max={100}
          value={progress.percent}
        />
      )}
    </div>
  );
}
