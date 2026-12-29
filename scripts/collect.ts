import { runCollection } from "../src/lib/collector";

async function main() {
  process.env.ENABLE_SCHEDULER = "false";
  const status = await runCollection("cli");
  console.log(JSON.stringify(status, null, 2));
  const failedAll = Object.values(status.sources).every((source) => !source.ok);
  if (failedAll) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
