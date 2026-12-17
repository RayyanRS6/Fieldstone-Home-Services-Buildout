import { ChevronRightIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

/**
 * The quiet "Open …" link in a card header. Ghost, small, pulled to the card's
 * content edge (`-me-2`) as SectionCard asks.
 */
export function CardLink({ to, children }: { to: string; children: ReactNode }): ReactElement {
  return (
    <Button className="-me-2 text-muted-foreground hover:text-foreground" render={<Link to={to} />} size="sm" variant="ghost">
      {children}
      <ChevronRightIcon aria-hidden="true" className="-me-1 opacity-60" />
    </Button>
  );
}

/**
 * A list that scrolls inside its card with a soft fade at the clipped edge, so
 * a busy day or a long backlog never stretches the row it sits in. Give it a
 * max height (and `flex-1` to fill a card stretched by its row neighbours).
 */
export function CardScroll({ children, className }: { children: ReactNode; className?: string }): ReactElement {
  return (
    <ScrollArea className={cn("min-h-0", className)} scrollFade>
      {children}
    </ScrollArea>
  );
}
