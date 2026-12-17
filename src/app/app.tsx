import { RouterProvider } from "react-router";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useIsMobile } from "@/hooks/use-media-query";
import { router } from "./router";

/** App root: global providers + the router. */
export function App(): React.ReactElement {
  // Phones keep their navigation and primary actions at the bottom of the screen,
  // so toasts drop in from the top there; larger screens use the bottom-right corner.
  const isMobile = useIsMobile();
  return (
    <TooltipProvider>
      <ToastProvider position={isMobile ? "top-center" : "bottom-right"}>
        <RouterProvider router={router} />
      </ToastProvider>
    </TooltipProvider>
  );
}
