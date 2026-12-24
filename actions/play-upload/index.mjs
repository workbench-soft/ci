import { fileURLToPath } from "node:url";
import { GOOGLE } from "../../scripts/play/api.ts";
import { ownNotes, sharedNotes } from "../../scripts/play/notes.ts";
import { release } from "../../scripts/play/release.ts";
import { playToken } from "../../scripts/play/token.ts";

const optional = (name) => (process.env[`INPUT_${name.toUpperCase()}`] ?? "").trim();
const input = (name) => {
  const value = optional(name);
  if (!value) throw new Error(`${name} is empty`);
  return value;
};

try {
  const key = input("service_account_json");
  const dir = optional("notes_dir");
  const job = {
    files: input("release_files"),
    name: input("release_name"),
    track: input("track"),
    notes: dir ? ownNotes(dir) : sharedNotes(fileURLToPath(new URL("notes.json", import.meta.url))),
    mapping: optional("mapping_file"),
    unsent: optional("changes_not_sent_for_review") === "true",
  };
  const play = { base: GOOGLE, package: input("package"), token: await playToken(key) };
  const codes = await release(play, job);
  console.log(`Play has ${job.name} (${codes.join(", ")}) on the ${job.track} track`);
} catch (error) {
  const message = error instanceof Error ? error.message : "The Play upload failed";
  console.log(`::error::${message.replace(/[\r\n]+/g, " ")}`);
  process.exitCode = 1;
}
