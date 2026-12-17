import { useEffect } from "react";
import { Outlet, ScrollRestoration, useMatches } from "react-router";
import type { RouteHandle } from "@/app/router";
import { BRAND } from "@/config/brand";
import { useCompanyBySlug } from "@/store";

/**
 * Sets the document title from the deepest route's `handle.title`. A tenant's
 * public page (/estimate/:companySlug) is the company's own: its tab reads
 * "Summit Home Services · Get an estimate", not ours.
 */
function useDocumentTitle(): void {
  const matches = useMatches();
  const title = [...matches]
    .reverse()
    .map((m) => (m.handle as RouteHandle | undefined)?.title)
    .find(Boolean);
  const tenant = useCompanyBySlug(matches.find((m) => m.params.companySlug)?.params.companySlug);
  const tenantName = tenant?.name;
  useEffect(() => {
    if (tenantName) document.title = title ? `${tenantName} · ${title}` : tenantName;
    else document.title = title ? `${title} · ${BRAND.name}` : `${BRAND.name} — Home services OS`;
  }, [title, tenantName]);
}

/** Root of every route: things that need router context but no surface chrome. */
export default function RootLayout(): React.ReactElement {
  useDocumentTitle();
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}
