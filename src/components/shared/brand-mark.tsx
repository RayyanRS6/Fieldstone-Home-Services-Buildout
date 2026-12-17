import { BRAND } from "@/config/brand";
import { cn } from "@/lib/utils";

/**
 * The Fieldstone mark: a roofline over a foundation, on the brand tile.
 * Matches public/favicon.svg and the PWA icons.
 */
export function BrandMark({
  className,
  title = BRAND.name,
}: {
  className?: string;
  title?: string;
}): React.ReactElement {
  return (
    <svg
      aria-label={title}
      className={cn("size-7 shrink-0", className)}
      fill="none"
      role="img"
      viewBox="0 0 32 32"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect className="fill-brand" height="32" rx="8" width="32" />
      <path
        d="M8.5 16.25 16 9.5l7.5 6.75"
        stroke="#fff"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="3"
      />
      <path d="M11.75 22h8.5" stroke="#fff" strokeLinecap="round" strokeWidth="3" />
    </svg>
  );
}

/** Mark + wordmark, for headers and the launcher. */
export function BrandLogo({ className }: { className?: string }): React.ReactElement {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <BrandMark />
      <span className="font-heading font-semibold text-[0.9375rem] tracking-tight">{BRAND.name}</span>
    </span>
  );
}
