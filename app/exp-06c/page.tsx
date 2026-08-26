import { getKnowledgeRuntimeSummary } from "@/lib/knowledge/runtime";
import { auditLessonCoverage, getCompatibleSessionGoals } from "@/lib/knowledge/pedagogy";
import { MODULE_IDS } from "@/lib/knowledge/contracts";
import LessonComposerLab from "./lesson-composer-lab";

export default function Exp06CPage() {
  const summary = getKnowledgeRuntimeSummary();
  const coverage = auditLessonCoverage();
  const goalsByModule = Object.fromEntries(MODULE_IDS.map((moduleId) => [moduleId, getCompatibleSessionGoals(moduleId)]));
  return <LessonComposerLab modules={summary.modules} coverage={coverage} goalsByModule={goalsByModule} />;
}
