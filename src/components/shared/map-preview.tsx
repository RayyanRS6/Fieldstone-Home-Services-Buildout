import { MapPinIcon } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/utils";

export interface MapPreviewPin {
  /** Horizontal position, 0–100 (% of the map's width). */
  x: number;
  /** Vertical position, 0–100 (% of the map's height). */
  y: number;
  /** Small chip above the pin, e.g. a technician's name. */
  label?: string;
  /** Draws the pin as a marker with a soft pulse. */
  active?: boolean;
}

export interface MapPreviewProps {
  /** First line of the bottom-left chip, usually the street address. */
  label?: string;
  /** Second line of the chip, e.g. "Austin, TX · 12 min away". */
  sublabel?: string;
  /** Defaults to one active pin near the centre. */
  pins?: readonly MapPreviewPin[];
  /** Sizing lives here — the default is a 16:10 box, e.g. pass "aspect-auto h-40". */
  className?: string;
  /** Adds hover life: the map eases closer and pins lift, with labels of quiet pins shown on hover. */
  interactive?: boolean;
}

/* The illustration is one fixed "city" on a 1200 × 800 canvas. Each map shows a
   420 × 260 window of it, picked from the label, so the same address always
   gets the same streets while different addresses look different. */
const CITY = { height: 800, width: 1200 } as const;
const VIEW = { height: 260, width: 420 } as const;
const STREET_TILT = "rotate(-11 600 400)";

const PARKS = [
  { height: 90, width: 130, x: 150, y: 120 },
  { height: 120, width: 170, x: 520, y: 290 },
  { height: 150, width: 120, x: 885, y: 96 },
  { height: 100, width: 150, x: 300, y: 530 },
  { height: 110, width: 190, x: 800, y: 566 },
  { height: 80, width: 110, x: 1016, y: 372 },
] as const;

const DEFAULT_PINS: readonly MapPreviewPin[] = [{ active: true, x: 50, y: 46 }];

/** Small stable string hash (djb2) — picks which part of the city a label shows. */
function hash(text: string): number {
  let value = 5381;
  for (const glyph of text) value = ((value << 5) + value + (glyph.codePointAt(0) ?? 0)) >>> 0;
  return value;
}

const clampPercent = (value: number): number => Math.min(100, Math.max(0, value));

/**
 * A stylised static map thumbnail: muted street grid, a few arterials, parks
 * and water, with brand-coloured pins. Deterministic — it is an illustration,
 * not a real map.
 *
 * @example
 * <MapPreview label={job.address.line1} sublabel={`${job.address.city}, ${job.address.state}`} />
 *
 * @example
 * // Dispatch overview
 * <MapPreview
 *   interactive
 *   className="aspect-auto h-64"
 *   pins={[
 *     { x: 28, y: 36, label: "Marcus" },
 *     { x: 62, y: 58, label: "Dana", active: true },
 *   ]}
 * />
 */
export function MapPreview({
  label,
  sublabel,
  pins = DEFAULT_PINS,
  className,
  interactive = false,
}: MapPreviewProps): React.ReactElement {
  const id = `map-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const seed = hash(label ?? "fieldstone");
  const originX = seed % (CITY.width - VIEW.width);
  const originY = (seed >>> 9) % (CITY.height - VIEW.height);

  return (
    <div
      aria-label={label ? `Map preview of ${label}` : "Map preview"}
      className={cn(
        "group/map relative isolate aspect-[16/10] w-full overflow-hidden rounded-xl border bg-muted",
        className,
      )}
      data-slot="map-preview"
      role="img"
    >
      <svg
        aria-hidden
        className={cn(
          "absolute inset-0 size-full",
          interactive &&
            "transition-transform duration-700 ease-(--ease-out-quint) group-hover/map:scale-[1.06] motion-reduce:transition-none",
        )}
        preserveAspectRatio="xMidYMid slice"
        viewBox={`${originX} ${originY} ${VIEW.width} ${VIEW.height}`}
      >
        <defs>
          <pattern
            height="42"
            id={`${id}-streets`}
            patternTransform={STREET_TILT}
            patternUnits="userSpaceOnUse"
            width="46"
          >
            <path
              className="stroke-white dark:stroke-neutral-800"
              d="M0 21H46M23 0V42"
              fill="none"
              strokeWidth="3"
            />
          </pattern>
          <pattern
            height="168"
            id={`${id}-avenues`}
            patternTransform={STREET_TILT}
            patternUnits="userSpaceOnUse"
            width="184"
          >
            <path
              className="stroke-white dark:stroke-neutral-800"
              d="M0 21H184M23 0V168"
              fill="none"
              strokeWidth="6.5"
            />
          </pattern>
        </defs>

        {/* Land, then the street grid (oversized so any crop stays covered) */}
        <rect className="fill-neutral-200/70 dark:fill-neutral-900" height="1600" width="2000" x="-400" y="-400" />
        <rect fill={`url(#${id}-streets)`} height="1600" width="2000" x="-400" y="-400" />
        <rect fill={`url(#${id}-avenues)`} height="1600" width="2000" x="-400" y="-400" />

        {/* Parks sit on the grid; water cuts across it */}
        <g className="fill-emerald-100 dark:fill-emerald-950" transform={STREET_TILT}>
          {PARKS.map((park) => (
            <rect height={park.height} key={`${park.x}-${park.y}`} rx="12" width={park.width} x={park.x} y={park.y} />
          ))}
        </g>
        <g className="fill-sky-200 stroke-sky-200 dark:fill-sky-950 dark:stroke-sky-950">
          <path
            d="M-80 250C180 150 330 420 600 380S980 640 1280 560"
            fill="none"
            strokeLinecap="round"
            strokeWidth="46"
          />
          <ellipse cx="128" cy="668" rx="112" ry="70" stroke="none" />
        </g>

        {/* Arterials run over everything, so they bridge the river */}
        <g className="stroke-white dark:stroke-neutral-700" fill="none" strokeLinecap="round">
          <path d="M-50 640L1250 170" strokeWidth="9" />
          <path d="M250 -50L640 850" strokeWidth="8" />
          <path d="M-50 430Q600 540 1250 300" strokeWidth="7" />
        </g>
      </svg>

      {/* Soft inner edge so the illustration sits inside its frame */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_24px_rgb(0_0_0/0.05)]"
      />

      {pins.map((pin, index) => (
        <span
          className={cn(
            "group/pin absolute size-0",
            pin.active && "z-10",
            interactive && "hover:z-20",
          )}
          data-slot="map-pin"
          // Pins are positional and static for the life of the thumbnail.
          key={index}
          style={{ left: `${clampPercent(pin.x)}%`, top: `${clampPercent(pin.y)}%` }}
        >
          {pin.active ? (
            <>
              <span
                aria-hidden
                className="absolute top-0 left-0 size-3 -translate-x-1/2 -translate-y-1/2 animate-pulse-ring rounded-full bg-brand/30 text-brand"
              />
              <MapPinIcon
                aria-hidden
                className={cn(
                  "absolute bottom-0 left-0 size-8 -translate-x-1/2 translate-y-[3px] fill-brand stroke-white drop-shadow-sm dark:stroke-neutral-950",
                  interactive &&
                    "origin-bottom transition-transform duration-200 ease-(--ease-out-quint) group-hover/pin:scale-110",
                )}
                strokeWidth={1.5}
              />
            </>
          ) : (
            <span
              aria-hidden
              className={cn(
                "absolute top-0 left-0 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand shadow-sm dark:border-neutral-950",
                interactive &&
                  "transition-transform duration-200 ease-(--ease-out-quint) group-hover/pin:scale-125",
              )}
            />
          )}
          {/* Invisible hit area so hover is forgiving */}
          {interactive && <span className="absolute -top-4 -left-4 size-8 rounded-full" />}
          {pin.label && (
            <span
              className={cn(
                "pointer-events-none absolute left-0 -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-1.5 py-0.5 font-medium text-[10px] text-popover-foreground leading-4 shadow-sm/5",
                pin.active ? "bottom-9" : "bottom-3",
                // Quiet pins reveal their label on hover — or always, where there is no hover.
                interactive &&
                  !pin.active &&
                  "opacity-0 transition-opacity duration-150 group-hover/pin:opacity-100 pointer-coarse:opacity-100",
              )}
            >
              {pin.label}
            </span>
          )}
        </span>
      ))}

      {(label || sublabel) && (
        <div className="absolute bottom-2.5 left-2.5 flex max-w-[calc(100%-1.25rem)] items-center gap-2 rounded-lg border bg-popover/92 py-1.5 pr-3 pl-2 text-popover-foreground shadow-sm/5 backdrop-blur-sm">
          <MapPinIcon aria-hidden className="size-4 shrink-0 text-brand" />
          <span className="grid min-w-0">
            {label && <span className="truncate font-medium text-xs leading-4">{label}</span>}
            {sublabel && <span className="truncate text-[11px] text-muted-foreground leading-4">{sublabel}</span>}
          </span>
        </div>
      )}
    </div>
  );
}
