import { CEFR_LEVELS } from "@/lib/knowledge/contracts";
import { getKnowledgeRuntimeSummary } from "@/lib/knowledge/runtime";
import GroundedCoachLab from "./grounded-coach-lab";

export default function Exp06DPage() {
  const summary = getKnowledgeRuntimeSummary();
  return <GroundedCoachLab modules={summary.modules} levels={[...CEFR_LEVELS]} />;
}
