import { CEFR_LEVELS } from "@/lib/knowledge/contracts";
import { getKnowledgeRuntimeSummary } from "@/lib/knowledge/runtime";
import GroundedSessionLab from "./grounded-session-lab";

export default function Exp06EPage() {
  const summary = getKnowledgeRuntimeSummary();
  return <GroundedSessionLab modules={summary.modules} levels={[...CEFR_LEVELS]} />;
}
