import { appendFileSync } from "node:fs";
import { cleanupTrust, type prepareTrust } from "./prepare.ts";

type Files = { state: string; output: string; temporaryDirectory: string };
type Write = (file: string, content: string) => void;

/** Save cleanup state first, and clean immediately if either runner metadata write fails. */
export function publishTrustResult(
  prepared: ReturnType<typeof prepareTrust>,
  files: Files,
  write: Write = appendFileSync,
) {
  try {
    if (prepared) write(files.state, `directory=${prepared.directory}\n`);
    write(files.output, `configured=${Boolean(prepared)}\nca_bundle=${prepared?.bundle ?? ""}\n`);
  } catch {
    if (prepared) cleanupTrust(prepared.directory, files.temporaryDirectory);
    throw new Error("Could not save approved-root action results");
  }
}
