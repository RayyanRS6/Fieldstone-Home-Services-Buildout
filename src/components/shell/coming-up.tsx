import { HammerIcon } from "lucide-react";

/** Placeholder body for a screen that has not been built yet. */
export function ComingUp({ title }: { title: string }): React.ReactElement {
  return (
    <div className="flex min-h-[60svh] flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="flex size-11 items-center justify-center rounded-xl border bg-muted text-muted-foreground">
        <HammerIcon className="size-5" />
      </div>
      <div className="space-y-1">
        <h1 className="font-semibold text-lg">{title}</h1>
        <p className="text-muted-foreground text-sm">This screen is being built.</p>
      </div>
    </div>
  );
}
