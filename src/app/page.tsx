import { getGoldenDataset } from "@/lib/demo-loader";
import { getActiveSnapshot } from "@/lib/snapshot-store";
import { WorkbenchClient } from "@/components/WorkbenchClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const snapshot = await getActiveSnapshot();
  const goldenCases = getGoldenDataset();

  return <WorkbenchClient snapshot={snapshot} goldenCases={goldenCases} />;
}
