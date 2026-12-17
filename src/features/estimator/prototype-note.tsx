import { ArrowRightIcon, FlaskConicalIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

/**
 * Demo aid, styled like the prototype pill: what a screen means in the
 * product, with a link to go and see it. Never part of the company's page.
 */
export function PrototypeNote({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return (
    <div
      className={cn(
        "flex w-full items-start gap-3 rounded-xl border border-dashed px-4 py-3 text-left text-muted-foreground text-xs leading-5",
        className,
      )}
    >
      <FlaskConicalIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <p className="text-pretty">
        <span className="font-medium text-foreground">Prototype note · </span>
        {children}
      </p>
    </div>
  );
}

/** The note's way into the product: "Open the pipeline →". */
export function PrototypeNoteLink({
  to,
  onClick,
  children,
}: {
  to: string;
  onClick?: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <Link
      className="inline-flex items-center gap-1 rounded-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onClick}
      to={to}
    >
      {children}
      <ArrowRightIcon aria-hidden="true" className="size-3" />
    </Link>
  );
}
