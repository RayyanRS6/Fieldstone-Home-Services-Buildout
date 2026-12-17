import { ArrowDownIcon, ArrowRightIcon, UsersRoundIcon } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { type ComponentType, type CSSProperties, type ReactElement, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { paths } from "@/app/paths";
import { CompanyAvatar } from "@/components/shared/company-avatar";
import { SpotlightCard } from "@/components/shared/spotlight-card";
import { experienceLinks, type NavItem } from "@/components/shell/nav";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useCurrentCompany } from "@/store";
import { DEMO_COMPANIES_ID } from "./demo-companies-section";
import { AdminPreview } from "./previews/admin-preview";
import { EstimatorPreview } from "./previews/estimator-preview";
import { FieldPreview } from "./previews/field-preview";
import { WorkspacePreview } from "./previews/workspace-preview";
import { LAUNCH_CONTAINER } from "./section-heading";

interface Experience extends NavItem {
  description: string;
  audience: string;
  Preview: ComponentType;
}

type ExperienceDetails = Pick<Experience, "description" | "audience" | "Preview">;

/** The launcher's four doors, in the navigation map's order. */
function useExperiences(companySlug: string): Experience[] {
  return useMemo(() => {
    const details = new Map<string, ExperienceDetails>([
      [
        paths.admin.root,
        {
          description: "Run the SaaS: companies, industry modules, plans, GHL connections.",
          audience: "For you, the platform operator",
          Preview: AdminPreview,
        },
      ],
      [
        paths.app.root,
        {
          description: "The office: pipeline, estimates, schedule, jobs, finance.",
          audience: "For owners, office staff, dispatch and sales",
          Preview: WorkspacePreview,
        },
      ],
      [
        paths.field.root,
        {
          description: "The field: today's stops, visits, notes and photos — installable on any phone.",
          audience: "For technicians on the road",
          Preview: FieldPreview,
        },
      ],
      [
        paths.estimate(companySlug),
        {
          description: "The homeowner: answer a few questions, watch the price build.",
          audience: "For homeowners, from the company's website",
          Preview: EstimatorPreview,
        },
      ],
    ]);
    return experienceLinks(companySlug).flatMap((item) => {
      const extra = details.get(item.to);
      return extra ? [{ ...item, ...extra }] : [];
    });
  }, [companySlug]);
}

/**
 * False for the page's first paint, true a frame later. The live previews read a whole generated
 * workspace (~1 s of a phone's CPU), so they wait until the hero is on screen; their frames have a
 * fixed height, so nothing moves when they arrive.
 */
function useAfterFirstPaint(): boolean {
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    let timer = 0;
    // A timeout queued from an animation frame runs after that frame has been painted.
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => setPainted(true), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, []);
  return painted;
}

function ExperienceCard({
  experience,
  index,
  showPreview,
}: {
  experience: Experience;
  index: number;
  showPreview: boolean;
}): ReactElement {
  const { title, to, icon: Icon, description, audience, Preview } = experience;
  return (
    // The entrance animates `translate` on the wrapper, so the card's own hover lift can use it too.
    <li className="animate-enter" style={{ "--i": index + 5 } as CSSProperties}>
      <SpotlightCard
        className="h-full overflow-hidden transition-[translate] duration-200 ease-(--ease-out-quint) hover:-translate-y-0.5 motion-reduce:transition-none"
        render={<Link to={to} />}
      >
        <div className="flex items-start gap-3.5 p-5 sm:p-6">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-background shadow-xs/5">
            <Icon aria-hidden="true" className="size-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold text-base">{title}</h3>
            <p className="mt-1 text-pretty text-muted-foreground text-sm">{description}</p>
            <p className="mt-2.5 flex items-center gap-1.5 text-muted-foreground text-xs">
              <UsersRoundIcon aria-hidden="true" className="size-3.5 shrink-0" />
              {audience}
            </p>
          </div>
          <ArrowRightIcon
            aria-hidden="true"
            className="mt-1 size-4 shrink-0 text-muted-foreground transition-[translate,color] duration-200 ease-(--ease-out-quint) group-hover/spotlight:translate-x-1 group-hover/spotlight:text-foreground group-focus-visible/spotlight:translate-x-1 group-focus-visible/spotlight:text-foreground"
          />
        </div>
        <div
          aria-hidden="true"
          className="@container relative mt-auto h-52 shrink-0 overflow-hidden border-t bg-canvas sm:h-56"
        >
          {showPreview && <Preview />}
        </div>
      </SpotlightCard>
    </li>
  );
}

/** "Choose an experience": the four surfaces, each with a live window into it. */
export function ExperienceSection(): ReactElement {
  const company = useCurrentCompany();
  const experiences = useExperiences(company.slug);
  const reduceMotion = useReducedMotion();
  const showPreviews = useAfterFirstPaint();
  const showDemoCompanies = (): void => {
    document
      .getElementById(DEMO_COMPANIES_ID)
      ?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  };
  return (
    <section aria-labelledby="experiences-title" className={cn(LAUNCH_CONTAINER, "pb-16 sm:pb-24")}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 className="flex items-center gap-2 font-semibold text-lg tracking-tight" id="experiences-title">
          <span aria-hidden="true" className="font-medium font-mono text-brand text-xs nums">
            01
          </span>
          <span aria-hidden="true" className="h-px w-4 bg-border" />
          Choose an experience
        </h2>
        <div className="flex min-w-0 items-center gap-2 text-muted-foreground text-xs">
          <span className="shrink-0">
            <span className="max-sm:hidden">Previews are live</span>
            <span className="sm:hidden">Live</span> from
          </span>
          <CompanyAvatar company={company} size="sm" />
          <span className="truncate font-medium text-foreground">{company.name}</span>
          <Button
            aria-label="Switch demo company"
            className="-me-2 shrink-0 text-muted-foreground"
            onClick={showDemoCompanies}
            size="xs"
            variant="ghost"
          >
            Switch
            <ArrowDownIcon aria-hidden="true" />
          </Button>
        </div>
      </div>
      <ul className="mt-4 grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
        {experiences.map((experience, index) => (
          <ExperienceCard experience={experience} index={index} key={experience.title} showPreview={showPreviews} />
        ))}
      </ul>
    </section>
  );
}
