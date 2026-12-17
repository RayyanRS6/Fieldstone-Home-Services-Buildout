import { MotionConfig } from "motion/react";
import type { ReactElement } from "react";
import { DemoCompaniesSection } from "./demo-companies-section";
import { ExperienceSection } from "./experience-section";
import { FlowSection } from "./flow-section";
import { Hero } from "./hero";
import { IndustriesSection } from "./industries-section";
import { LaunchFooter } from "./launch-footer";
import { LaunchTopBar } from "./launch-top-bar";

/**
 * The launcher at "/": the product in one screen, and a door into each of the
 * four experiences. Motion follows the visitor's reduced-motion setting.
 */
export default function LaunchPage(): ReactElement {
  return (
    <MotionConfig reducedMotion="user">
      <div className="relative isolate flex min-h-svh flex-col overflow-x-clip bg-background text-foreground">
        <LaunchTopBar />
        <main className="flex-1">
          <Hero />
          <ExperienceSection />
          <FlowSection />
          <IndustriesSection />
          <DemoCompaniesSection />
        </main>
        <LaunchFooter />
      </div>
    </MotionConfig>
  );
}
