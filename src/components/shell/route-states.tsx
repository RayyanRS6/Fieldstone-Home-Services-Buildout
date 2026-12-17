import { CompassIcon, RotateCcwIcon, TriangleAlertIcon } from "lucide-react";
import { isRouteErrorResponse, Link, useLocation, useRouteError } from "react-router";
import { paths } from "@/app/paths";
import { BrandMark } from "@/components/shared/brand-mark";
import { Button } from "@/components/ui/button";

/** Shown while a lazy route chunk loads. Deliberately quiet — chunks arrive in a few ms. */
export function RouteFallback(): React.ReactElement {
  return (
    <div
      aria-busy="true"
      aria-label="Loading"
      className="flex min-h-[40svh] flex-1 items-center justify-center"
      role="status"
    >
      <BrandMark className="size-8 animate-pulse" />
    </div>
  );
}

/** Full-screen variant used before the first route has rendered. */
export function AppFallback(): React.ReactElement {
  return (
    <div aria-busy="true" className="flex min-h-svh items-center justify-center bg-canvas" role="status">
      <BrandMark className="size-9 animate-pulse" />
    </div>
  );
}

function StateScreen({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="flex min-h-[70svh] flex-1 flex-col items-center justify-center gap-5 p-8 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl border bg-muted text-muted-foreground">
        {icon}
      </div>
      <div className="max-w-sm space-y-1.5">
        <h1 className="font-semibold text-xl tracking-tight">{title}</h1>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">{children}</div>
    </div>
  );
}

/** Where "back" leads from a missing page: the root of the surface it was asked for. */
function surfaceHome(pathname: string): { label: string; to: string } | undefined {
  if (pathname.startsWith(paths.admin.root)) return { label: "Back to overview", to: paths.admin.root };
  if (pathname.startsWith(paths.app.root)) return { label: "Back to dashboard", to: paths.app.root };
  return undefined;
}

export function NotFound(): React.ReactElement {
  const home = surfaceHome(useLocation().pathname);
  return (
    <StateScreen
      description="The page you're looking for doesn't exist or has moved."
      icon={<CompassIcon className="size-5" />}
      title="Page not found"
    >
      {home ? (
        <>
          <Button render={<Link to={home.to} />}>{home.label}</Button>
          <Button render={<Link to={paths.home} />} variant="outline">
            Back to start
          </Button>
        </>
      ) : (
        <>
          <Button render={<Link to={paths.home} />}>Back to start</Button>
          <Button render={<Link to={paths.app.root} />} variant="outline">
            Open workspace
          </Button>
        </>
      )}
    </StateScreen>
  );
}

/** Route-level error boundary. */
export function RouteError(): React.ReactElement {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />;
  const message = error instanceof Error ? error.message : "Something unexpected happened.";
  return (
    <StateScreen
      description={message}
      icon={<TriangleAlertIcon className="size-5" />}
      title="This screen hit a problem"
    >
      <Button onClick={() => window.location.reload()}>
        <RotateCcwIcon />
        Reload
      </Button>
      <Button render={<Link to={paths.home} />} variant="outline">
        Back to start
      </Button>
    </StateScreen>
  );
}
