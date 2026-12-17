import { CameraIcon, ImagePlusIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type PhotoKind = "before" | "progress" | "after";

export interface PhotoTileProps {
  /** 0–360. The whole image is derived from it, so one hue always paints the same tile. */
  hue: number;
  caption?: string;
  /** Adds a small tag and tunes the mood: "before" is duller, "after" brighter. */
  kind?: PhotoKind;
  /** Faint watermark icon (default: a camera). */
  icon?: LucideIcon;
  aspect?: "square" | "video" | "portrait";
  className?: string;
}

const ASPECT = {
  portrait: "aspect-[3/4]",
  square: "aspect-square",
  video: "aspect-video",
} as const;

const KIND = {
  after: { chroma: 1.12, dot: "bg-emerald-400", label: "After", lightness: 0.03 },
  before: { chroma: 0.55, dot: "bg-amber-400", label: "Before", lightness: -0.05 },
  progress: { chroma: 0.85, dot: "bg-sky-400", label: "In progress", lightness: 0 },
} as const;

/* Film grain: one small tile of grey SVG noise, overlay-blended onto every photo. */
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='.33 .33 .33 0 0 .33 .33 .33 0 0 .33 .33 .33 0 0 0 0 0 0 .55'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

/** Layered gradients that read as an out-of-focus photo: light source, shadow mass, a surface edge, vignette, grain. */
function photoBackground(hue: number, kind: PhotoKind | undefined): React.CSSProperties {
  const h = ((Math.round(hue) % 360) + 360) % 360;
  const mood = kind ? KIND[kind] : { chroma: 1, lightness: 0 };
  // Deterministic "composition": where the light falls and how the surface edge runs.
  const vary = (salt: number, range: number): number => (h * salt + salt * 17) % range;
  const lightX = 14 + vary(7, 58);
  const lightY = 10 + vary(11, 30);
  const shadeX = 100 - lightX + vary(3, 14) - 7;
  const edgeAngle = 168 + vary(5, 26);
  const edgeAt = 54 + vary(13, 18);
  const tilt = 120 + vary(9, 50);

  const color = (lightness: number, chroma: number, shift: number, alpha = 1): string =>
    `oklch(${(lightness + mood.lightness).toFixed(3)} ${(chroma * mood.chroma).toFixed(3)} ${(h + shift + 360) % 360} / ${alpha})`;

  return {
    backgroundBlendMode: "overlay, normal, normal, normal, normal, normal",
    backgroundImage: [
      GRAIN,
      `radial-gradient(120% 95% at 50% 42%, transparent 48%, ${color(0.2, 0.03, 0, 0.46)} 100%)`,
      `radial-gradient(58% 54% at ${lightX}% ${lightY}%, ${color(0.96, 0.05, -24, 0.9)}, transparent 72%)`,
      `radial-gradient(72% 62% at ${shadeX}% 92%, ${color(0.3, 0.09, 36, 0.72)}, transparent 70%)`,
      `linear-gradient(${edgeAngle}deg, transparent ${edgeAt}%, ${color(0.26, 0.05, 12, 0.24)} ${edgeAt + 1.2}%, ${color(0.26, 0.05, 12, 0.08)} 100%)`,
      `linear-gradient(${tilt}deg, ${color(0.82, 0.075, -8)}, ${color(0.55, 0.115, 26)})`,
    ].join(", "),
  };
}

/**
 * A generated stand-in for a job photo — the prototype has no real images. One
 * hue always produces the same picture, so a job's photos stay recognisable
 * between screens.
 *
 * @example
 * <PhotoTile hue={photo.hue} caption={photo.caption} kind={photo.kind} />
 * <PhotoTile hue={205} aspect="video" icon={ThermometerIcon} caption="Condenser nameplate" />
 */
export function PhotoTile({
  hue,
  caption,
  kind,
  icon: Icon = CameraIcon,
  aspect = "square",
  className,
}: PhotoTileProps): React.ReactElement {
  return (
    <div
      aria-label={caption ?? (kind ? `${KIND[kind].label} photo` : "Photo")}
      className={cn(
        "relative isolate w-full overflow-hidden rounded-xl bg-muted [container-type:inline-size] dark:brightness-90",
        ASPECT[aspect],
        className,
      )}
      data-slot="photo-tile"
      role="img"
      style={photoBackground(hue, kind)}
    >
      <Icon
        aria-hidden
        className="absolute top-1/2 left-1/2 size-[clamp(1.125rem,22cqi,3.25rem)] -translate-x-1/2 -translate-y-1/2 text-white/40"
        strokeWidth={1.5}
      />
      {kind && (
        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/45 px-1.5 py-0.5 font-medium text-[10px] text-white leading-4 backdrop-blur-sm">
          <span aria-hidden className={cn("size-1.5 rounded-full", KIND[kind].dot)} />
          {KIND[kind].label}
        </span>
      )}
      {caption && (
        <span className="absolute inset-x-0 bottom-0 truncate bg-linear-to-t from-black/65 via-black/30 to-transparent px-2.5 pt-7 pb-2 font-medium text-[11px] text-white leading-4">
          {caption}
        </span>
      )}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-black/8 ring-inset dark:ring-white/10"
      />
    </div>
  );
}

export interface PhotoGridPhoto {
  id: string;
  hue: number;
  caption?: string;
  kind?: PhotoKind;
}

export interface PhotoGridProps {
  photos: readonly PhotoGridPhoto[];
  /** Show at most this many tiles; the last one carries a "+N more" overlay. */
  max?: number;
  className?: string;
  /** Adds a dashed "Add photo" tile at the end. */
  onAdd?: () => void;
  /** Makes each tile a button (open a viewer, jump to the gallery). */
  onSelect?: (photo: PhotoGridPhoto) => void;
}

const TILE_BUTTON =
  "relative block w-full cursor-pointer rounded-xl outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98]";

/**
 * Responsive grid of photo tiles with a "+N more" overflow tile and an optional
 * dashed "Add photo" tile.
 *
 * @example
 * <PhotoGrid photos={job.photos} max={6} onAdd={() => actions.addJobPhoto(job.id)} />
 */
export function PhotoGrid({ photos, max, className, onAdd, onSelect }: PhotoGridProps): React.ReactElement {
  const limit = max === undefined ? photos.length : Math.max(1, max);
  const visible = photos.slice(0, limit);
  const hidden = photos.length - visible.length;

  if (photos.length === 0 && !onAdd) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center text-muted-foreground text-sm",
          className,
        )}
        data-slot="photo-grid"
      >
        No photos yet
      </div>
    );
  }

  return (
    <ul
      className={cn("grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2", className)}
      data-slot="photo-grid"
    >
      {visible.map((photo, index) => {
        const overflow = hidden > 0 && index === visible.length - 1;
        const tile = (
          <>
            {overflow ? (
              <PhotoTile hue={photo.hue} />
            ) : (
              <PhotoTile caption={photo.caption} hue={photo.hue} kind={photo.kind} />
            )}
            {overflow && (
              <span className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-black/65 text-white backdrop-blur-[3px]">
                <span className="nums font-semibold text-base leading-5">+{hidden}</span>
                <span className="text-[11px] leading-4 opacity-80">more</span>
              </span>
            )}
          </>
        );
        return (
          <li className="min-w-0" key={photo.id}>
            {onSelect ? (
              <button className={TILE_BUTTON} onClick={() => onSelect(photo)} type="button">
                {tile}
              </button>
            ) : (
              <div className="relative">{tile}</div>
            )}
          </li>
        );
      })}
      {onAdd && (
        <li className="min-w-0">
          <button
            className="flex aspect-square w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-input border-dashed text-muted-foreground text-xs outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            onClick={onAdd}
            type="button"
          >
            <ImagePlusIcon aria-hidden className="size-5 opacity-80" />
            Add photo
          </button>
        </li>
      )}
    </ul>
  );
}
