import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { linkParams } from "@/app/paths";
import { useCatalog, useLookups, useWorkspaceSlice } from "@/store";
import { type BuilderSeed, seedFrom } from "./draft";

const LINK_KEYS = [linkParams.lead, linkParams.customer, linkParams.edit] as const;

/**
 * Reads `?lead=` / `?customer=` / `?edit=` into the builder's starting point,
 * then clears them from the URL. A later deep link to this same page (the
 * route stays mounted) starts the form over with a new `key`.
 */
export function useBuilderSeed(): BuilderSeed {
  const [params, setParams] = useSearchParams();
  const lookups = useLookups();
  const catalog = useCatalog();
  const settings = useWorkspaceSlice("settings");

  const leadId = params.get(linkParams.lead) ?? undefined;
  const customerId = params.get(linkParams.customer) ?? undefined;
  const editId = params.get(linkParams.edit) ?? undefined;
  const hasLink = Boolean(leadId || customerId || editId);
  const signature = hasLink ? `${leadId ?? ""}|${customerId ?? ""}|${editId ?? ""}` : "";

  const [seed, setSeed] = useState<BuilderSeed>(() =>
    seedFrom({ leadId, customerId, editId }, lookups, settings, catalog, 0),
  );
  // The link the current seed was read from; the first render has already read it.
  const handled = useRef(signature);

  useEffect(() => {
    if (!hasLink) {
      handled.current = "";
      return;
    }
    if (handled.current !== signature) {
      handled.current = signature;
      setSeed((current) => seedFrom({ leadId, customerId, editId }, lookups, settings, catalog, current.key + 1));
    }
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const key of LINK_KEYS) next.delete(key);
        return next;
      },
      { replace: true },
    );
  }, [hasLink, signature, leadId, customerId, editId, lookups, settings, catalog, setParams]);

  return seed;
}
