// Puts files into "On My iPhone" of a simulator, or compares what is there with the files a flow has to leave.
// node ios-phone-files.ts put|check <simulator udid> <folder>
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const GROUP = "group.com.apple.FileProvider.LocalStorage";

/** Each file under a folder with the hash of its bytes. The system's own hidden files stay out. */
export function tree(folder: string, inside = ""): Record<string, string> {
  const found: Record<string, string> = {};
  for (const item of readdirSync(join(folder, inside), { withFileTypes: true })) {
    if (item.name.startsWith(".")) continue;
    const path = inside ? `${inside}/${item.name}` : item.name;
    if (item.isDirectory()) Object.assign(found, tree(folder, path));
    else
      found[path] = createHash("sha256")
        .update(readFileSync(join(folder, path)))
        .digest("hex");
  }
  return found;
}

/** What differs from the wanted files, a line per file. */
export function differences(wanted: Record<string, string>, got: Record<string, string>): string[] {
  const paths = [...new Set([...Object.keys(wanted), ...Object.keys(got)])].toSorted();
  return paths.flatMap((path) => {
    if (!(path in got)) return [`missing: ${path}`];
    if (!(path in wanted)) return [`not expected: ${path}`];
    return wanted[path] === got[path] ? [] : [`other content: ${path}`];
  });
}

/** The folder that the Files app calls "On My iPhone". Its container has a random name and a plist with the real one. */
function phoneFolder(udid: string): string | undefined {
  const groups = join(
    homedir(),
    "Library/Developer/CoreSimulator/Devices",
    udid,
    "data/Containers/Shared/AppGroup",
  );
  const container = readdirSync(groups).find((name) => {
    const plist = join(groups, name, ".com.apple.mobile_container_manager.metadata.plist");
    if (!existsSync(plist)) return false;
    const args = ["-c", "Print :MCMMetadataIdentifier", plist];
    return execFileSync("/usr/libexec/PlistBuddy", args, { encoding: "utf8" }).trim() === GROUP;
  });
  return container && join(groups, container, "File Provider Storage");
}

function main([mode, udid, folder]: string[]): void {
  if (!mode || !udid || !folder) throw new Error("Usage: put|check <simulator udid> <folder>");
  const phone = phoneFolder(udid);
  if (!phone) throw new Error(`The simulator has no container ${GROUP}`);
  if (mode === "put") {
    mkdirSync(phone, { recursive: true });
    cpSync(folder, phone, { recursive: true });
    console.log(`On My iPhone holds: ${Object.keys(tree(phone)).join(", ")}`);
    return;
  }
  const wrong = differences(tree(folder), tree(phone));
  for (const line of wrong) console.log(`::error::On My iPhone, ${line}`);
  if (wrong.length > 0) process.exit(1);
  console.log("On My iPhone holds the expected files with the same bytes");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(process.argv.slice(2));
