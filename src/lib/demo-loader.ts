import demoSnapshotRaw from "@/data/demo-snapshot.json";
import goldenSetRaw from "../../evals/golden_set.json";
import {
  DailyEditionSnapshot,
  DailyEditionSnapshotSchema,
  GoldenCase,
  GoldenCaseSchema,
} from "./schemas";
import { z } from "zod";

let cachedSnapshot: DailyEditionSnapshot | null = null;
let cachedGoldenSet: GoldenCase[] | null = null;

/**
 * Loads and validates the baked-in Public Demo Mode snapshot.
 * Zero network calls, zero API keys, deterministic startup for Cloud Run.
 */
export function getDemoSnapshot(): DailyEditionSnapshot {
  if (!cachedSnapshot) {
    cachedSnapshot = DailyEditionSnapshotSchema.parse(demoSnapshotRaw);
  }
  return cachedSnapshot;
}

export function getGoldenDataset(): GoldenCase[] {
  if (!cachedGoldenSet) {
    cachedGoldenSet = z.array(GoldenCaseSchema).parse(goldenSetRaw);
  }
  return cachedGoldenSet;
}
