import { getDemoSnapshot, getGoldenDataset } from "@/lib/demo-loader";
import { WorkbenchClient } from "@/components/WorkbenchClient";

export const dynamic = "force-static";

export default function HomePage() {
  const snapshot = getDemoSnapshot();
  const goldenCases = getGoldenDataset();

  return <WorkbenchClient snapshot={snapshot} goldenCases={goldenCases} />;
}
