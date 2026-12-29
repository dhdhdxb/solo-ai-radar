import cron from "node-cron";
import { runCollection } from "./collector";

const runtime = globalThis as unknown as { radarSchedulerStarted?: boolean };

export function startScheduler() {
  if (runtime.radarSchedulerStarted) return;
  if (process.env.ENABLE_SCHEDULER === "false") return;
  runtime.radarSchedulerStarted = true;

  cron.schedule(
    "0 9 * * *",
    () => {
      void runCollection("schedule").catch((error) => {
        console.error("scheduled collect failed", error);
      });
    },
    { timezone: "Asia/Shanghai" },
  );

  console.log("Solo AI Radar scheduler armed for 09:00 Asia/Shanghai");
}
