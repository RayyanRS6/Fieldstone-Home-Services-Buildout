import { type ReactElement, useEffect, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { BrandLogo } from "@/components/shared/brand-mark";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { BRAND } from "@/config/brand";
import { cn } from "@/lib/utils";
import { LAUNCH_CONTAINER } from "./section-heading";

/** True once the page has scrolled past `offset` — the bar only draws its hairline then. */
function useScrolledPast(offset: number): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = (): void => setScrolled(window.scrollY > offset);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, [offset]);
  return scrolled;
}

/** Slim sticky bar: the logo, an honest "prototype" chip and the theme switch. */
export function LaunchTopBar(): ReactElement {
  const scrolled = useScrolledPast(8);
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b pt-safe transition-[background-color,border-color] duration-200 ease-(--ease-out-quint)",
        scrolled ? "border-border bg-background/80 backdrop-blur-xl" : "border-transparent bg-background/0",
      )}
    >
      <div className={cn(LAUNCH_CONTAINER, "flex h-14 items-center gap-3")}>
        <Link
          aria-label={`${BRAND.name} — home`}
          className="-mx-1.5 rounded-lg px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          to={paths.home}
        >
          <BrandLogo />
        </Link>
        <div className="ms-auto flex items-center gap-2">
          <Badge className="rounded-full px-2 text-muted-foreground" variant="outline">
            <span className="sm:hidden">Prototype</span>
            <span className="hidden sm:inline">Frontend prototype · sample data</span>
          </Badge>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
