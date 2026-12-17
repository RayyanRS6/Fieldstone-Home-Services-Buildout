import { isToday } from "date-fns";
import { ArrowRightIcon } from "lucide-react";
import { type ReactElement, type ReactNode, useMemo } from "react";
import { PhotoGrid, type PhotoGridPhoto, type PhotoKind } from "@/components/shared/photo-tile";
import { FieldSection } from "@/components/shell/field-screen";
import { dateTime, dayLabel, plural, time } from "@/lib/format";
import { useLookups } from "@/store";
import type { Appointment, VisitOutcome } from "@/types";

/** "System age: 14 years" → label + value, for findings written as a short label and a value. */
function splitFinding(finding: string): { label?: string; value: string } {
  const at = finding.indexOf(": ");
  if (at > 0 && at <= 28) return { label: finding.slice(0, at), value: finding.slice(at + 2) };
  return { value: finding };
}

/** "today" · "tomorrow" · "Mon, Dec 7" — for the middle of a sentence. */
function dueLabel(dueAt: string): string {
  const label = dayLabel(dueAt);
  return label.includes(",") ? label : label.toLowerCase();
}

/** The photos the technician took; seeded visits only have a count, so paint a stable set from the visit's id. */
function visitPhotos(stop: Appointment, outcome: VisitOutcome | undefined): PhotoGridPhoto[] {
  if (outcome?.photos) {
    return outcome.photos.map((photo, index) => ({ id: `${stop.id}_photo_${index}`, ...photo }));
  }
  const count = outcome?.photosCount ?? 0;
  let seed = 0;
  for (const char of stop.id) seed = (seed * 31 + char.charCodeAt(0)) % 360;
  const kindAt = (index: number): PhotoKind =>
    stop.type === "follow_up" ? "after" : stop.type === "maintenance" && index % 2 === 1 ? "after" : "before";
  return Array.from({ length: count }, (_, index) => ({
    id: `${stop.id}_photo_${index}`,
    hue: (seed + index * 47) % 360,
    kind: kindAt(index),
  }));
}

function Block({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="flex flex-col gap-1.5 border-t px-4 py-3.5 first:border-t-0">
      <span className="text-[13px] text-muted-foreground leading-5">{label}</span>
      {children}
    </div>
  );
}

/**
 * What the technician recorded when they finished the visit — read-only, in
 * place of the action bar once a visit is completed.
 */
export function VisitSummary({ stop, outcome }: { stop: Appointment; outcome: VisitOutcome | undefined }): ReactElement {
  const lookups = useLookups();
  const photos = useMemo(() => visitPhotos(stop, outcome), [stop, outcome]);
  const completedAt = outcome?.completedAt;
  // What the office does next with the opportunity — set from this visit's recommendation.
  const nextAction = lookups.lead(stop.leadId)?.nextAction;

  return (
    <FieldSection
      action={
        completedAt ? (
          <span className="nums">
            Completed {isToday(new Date(completedAt)) ? `at ${time(completedAt)}` : dateTime(completedAt)}
          </span>
        ) : undefined
      }
      title="Visit summary"
    >
      <div className="min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-xs/5">
        {outcome ? (
          <>
            <div className="px-4 py-3.5">
              <p className="text-pretty text-[15px] leading-6">{outcome.summary || "No summary was written."}</p>
            </div>
            {outcome.findings.length > 0 && (
              <Block label="Findings">
                <ul className="flex flex-col gap-1.5">
                  {outcome.findings.map((finding) => {
                    const { label, value } = splitFinding(finding);
                    return (
                      <li className="flex gap-2.5 text-pretty text-[15px] leading-6" key={finding}>
                        <span aria-hidden="true" className="mt-2.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/48" />
                        <span className="min-w-0">
                          {label && <span className="font-medium">{label}: </span>}
                          {value}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </Block>
            )}
            <Block label={photos.length > 0 ? plural(photos.length, "photo") : "Photos"}>
              {photos.length > 0 ? (
                <PhotoGrid max={4} photos={photos} />
              ) : (
                <p className="text-[15px] text-muted-foreground">No photos were added.</p>
              )}
            </Block>
            {outcome.recommendedNextStep && (
              <Block label="Recommended next step">
                <p className="flex gap-2 text-pretty font-medium text-[15px] leading-6">
                  <ArrowRightIcon aria-hidden="true" className="mt-1 size-4 shrink-0 text-muted-foreground" />
                  {outcome.recommendedNextStep}
                </p>
                {nextAction && (
                  <p className="ps-6 text-[13px] text-muted-foreground leading-5">
                    In the office: {nextAction.label} · due {dueLabel(nextAction.dueAt)}
                  </p>
                )}
              </Block>
            )}
          </>
        ) : (
          <p className="px-4 py-3.5 text-[15px] text-muted-foreground">Completed — no write-up was saved with this visit.</p>
        )}
      </div>
    </FieldSection>
  );
}
