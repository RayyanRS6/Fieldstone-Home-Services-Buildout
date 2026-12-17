// Smoke test for scripts/run-ts.mjs: alias resolution + TS + lucide imports work in Node.
import { PIPELINE_STAGES } from "@/data/pipeline";
import { MODULES } from "@/data/modules";
import { money, relativeTime } from "@/lib/format";

console.log(`stages: ${PIPELINE_STAGES.map((s) => s.name).join(" → ")}`);
console.log(`modules: ${MODULES.map((m) => `${m.name}(${m.status})`).join(", ")}`);
console.log(`format: ${money(12480)} · ${relativeTime(new Date(Date.now() - 5 * 60_000))}`);
