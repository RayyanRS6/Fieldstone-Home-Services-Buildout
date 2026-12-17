import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { App } from "@/app/app";
import { registerServiceWorker } from "@/app/service-worker";
// Starts listening for the browser's install prompt at boot: it can fire before the
// technician app's lazy chunks (which offer "Install") have loaded.
import "@/hooks/use-install-prompt";

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerServiceWorker();
