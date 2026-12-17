import type { ReactElement } from "react";
import { cn } from "@/lib/utils";
import type { Company } from "@/types";

export type CompanyAvatarSize = "sm" | "md" | "lg" | "xl";

const SIZE: Record<CompanyAvatarSize, string> = {
  sm: "size-6 rounded-md text-[0.625rem]",
  md: "size-8 rounded-lg text-xs",
  lg: "size-10 rounded-xl text-sm",
  xl: "size-14 rounded-2xl text-lg",
};

export interface CompanyAvatarProps {
  company: Pick<Company, "name" | "initials" | "brandColor">;
  size?: CompanyAvatarSize;
  className?: string;
}

/**
 * The tenant's logo stand-in: a rounded square filled with the company's brand
 * colour and its initials in white. Decorative — always show the name next to it.
 *
 * @example
 * <CompanyAvatar company={company} />
 * <CompanyAvatar company={company} size="xl" />
 */
export function CompanyAvatar({ company, size = "md", className }: CompanyAvatarProps): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        // The inset hairline keeps pale brand colours from dissolving into the surface.
        "inline-flex shrink-0 select-none items-center justify-center align-middle font-semibold text-white leading-none tracking-tight inset-ring inset-ring-black/10 inset-shadow-[0_1px_--theme(--color-white/16%)]",
        SIZE[size],
        className,
      )}
      data-slot="company-avatar"
      style={{ backgroundColor: company.brandColor }}
      title={company.name}
    >
      {company.initials}
    </span>
  );
}
