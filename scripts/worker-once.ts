import { sqlClient } from "@/db";
import { runWorker } from "@/lib/worker";

void runWorker({ once: true })
  .finally(() => sqlClient.end());
