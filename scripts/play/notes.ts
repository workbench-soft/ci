import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Note = { language: string; text: string };

// Each store locale takes the line of its language prefix, so en-US and en-AU share "en".
const LOCALES = "en-US en-AU ru-RU de-DE fr-FR es-ES zh-CN ja-JP ko-KR no-NO".split(" ");

export function sharedNotes(file: string): Note[] {
  const lines = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
  return LOCALES.map((language) => {
    const text = lines[language.split("-")[0]!];
    if (!text) throw new Error(`notes.json has no line for ${language}`);
    return { language, text };
  });
}

export function ownNotes(dir: string): Note[] {
  if (!existsSync(dir)) throw new Error(`notes_dir ${dir} is missing`);
  const files = readdirSync(dir, { withFileTypes: true }).filter(
    (entry) => entry.isFile() && entry.name.startsWith("whatsnew-"),
  );
  if (files.length === 0) throw new Error("notes_dir has no whatsnew-* files");
  return files.map(({ name }) => {
    const text = readFileSync(join(dir, name), "utf8");
    if (!text.trim()) throw new Error(`Empty Play release notes: ${name}`);
    return { language: name.slice("whatsnew-".length), text };
  });
}
