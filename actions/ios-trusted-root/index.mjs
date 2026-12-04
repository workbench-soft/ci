import { publishTrustResult } from "../../scripts/ios-trust/action-result.ts";
import { prepareTrust } from "../../scripts/ios-trust/prepare.ts";

try {
  const prepared = prepareTrust({
    certificates: process.env.INPUT_CERTIFICATES ?? "",
    fingerprints: process.env.INPUT_SHA256 ?? "",
    simulator: process.env.INPUT_SIMULATOR ?? "",
    temporaryDirectory: process.env.RUNNER_TEMP ?? "",
  });
  publishTrustResult(prepared, {
    state: process.env.GITHUB_STATE ?? "",
    output: process.env.GITHUB_OUTPUT ?? "",
    temporaryDirectory: process.env.RUNNER_TEMP ?? "",
  });
  console.log(
    prepared
      ? `Configured ${prepared.count} approved root certificates`
      : "Using standard certificate trust",
  );
} catch (error) {
  console.error(
    `::error::${error instanceof Error ? error.message.replace(/[\r\n]/g, " ") : "Root preparation failed"}`,
  );
  process.exitCode = 1;
}
