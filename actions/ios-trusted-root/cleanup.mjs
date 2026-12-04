import { cleanupTrust } from "../../scripts/ios-trust/prepare.ts";

try {
  cleanupTrust(process.env.STATE_directory ?? "", process.env.RUNNER_TEMP ?? "");
} catch {
  console.error("::error::Could not clean up the action's temporary trust files");
  process.exitCode = 1;
}
