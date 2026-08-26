import { getKnowledgeRuntimeSummary } from "@/lib/knowledge/runtime";
import fishExportJson from "@/knowledge/exports/fish/english-foundations-v1/manifest.json";
import type { FishExportManifest } from "@/lib/knowledge/contracts";

import KnowledgeRuntimeLab from "./runtime-lab";

export default function Exp06BPage() {
  const summary = getKnowledgeRuntimeSummary();

  return <KnowledgeRuntimeLab summary={summary} fishExport={fishExportJson as unknown as FishExportManifest} />;
}
