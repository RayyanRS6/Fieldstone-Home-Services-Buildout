/**
 * /estimate/:companySlug — the company's public price calculator. A thin
 * wrapper: it picks the calculators the company has published (already
 * narrowed to its modules, service scope and switched-on services), reads a
 * ?module=&service= deep link once, and hands both to <EstimatorFlow/>. A
 * suspended account's page takes no requests.
 */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { linkParams } from "@/app/paths";
import { usePublicCompany } from "@/components/shell/public-layout";
import { useCatalogFor } from "@/store";
import { EstimatorFlow } from "./estimator-flow";
import { EstimatorUnavailable } from "./estimator-unavailable";

interface DeepLink {
  companyId: string;
  module?: string;
  service?: string;
}

export default function EstimatorPage(): React.ReactElement {
  const company = usePublicCompany();
  const catalog = useCatalogFor(company.id);
  const calculators = useMemo(() => catalog?.calculators.filter((config) => config.published) ?? [], [catalog]);

  const [searchParams, setSearchParams] = useSearchParams();
  const moduleParam = searchParams.get(linkParams.module) ?? undefined;
  const serviceParam = searchParams.get(linkParams.service) ?? undefined;
  const linked = Boolean(moduleParam || serviceParam);

  // The deep link is remembered here and cleared from the address bar, so a reload starts fresh.
  const [deepLink, setDeepLink] = useState<DeepLink>({ companyId: company.id, module: moduleParam, service: serviceParam });
  if (linked && (deepLink.companyId !== company.id || deepLink.module !== moduleParam || deepLink.service !== serviceParam)) {
    setDeepLink({ companyId: company.id, module: moduleParam, service: serviceParam });
  }
  useEffect(() => {
    if (!linked) return;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(linkParams.module);
        next.delete(linkParams.service);
        return next;
      },
      { replace: true },
    );
  }, [linked, setSearchParams]);

  // A suspension stops everything customer-facing: the page takes no requests until the account is reinstated.
  if (company.status === "suspended") return <EstimatorUnavailable company={company} reason="paused" />;

  // Only a link meant for this company counts; a module it does not offer is ignored.
  const start = deepLink.companyId === company.id ? deepLink : { companyId: company.id };
  const initialModuleId = calculators.find((config) => config.moduleId === start.module)?.moduleId;

  return (
    <EstimatorFlow
      calculators={calculators}
      company={company}
      initialModuleId={initialModuleId}
      initialServiceId={start.service}
      // A new company or a new deep link starts a new estimate.
      key={`${company.id}|${start.module ?? ""}|${start.service ?? ""}`}
    />
  );
}
