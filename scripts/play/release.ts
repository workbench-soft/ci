import { call, type Play } from "./api.ts";
import { bundles } from "./bundles.ts";
import type { Note } from "./notes.ts";
import { upload } from "./resumable.ts";
import { Transient } from "./retry.ts";

export type Release = {
  files: string;
  name: string;
  track: string;
  notes: Note[];
  mapping: string;
  /** Play won't send this app for review on its own. */
  unsent: boolean;
};

async function checkTrack(play: Play, edit: string, track: string): Promise<void> {
  const { tracks = [] } = await call<{ tracks?: { track: string }[] }>(play, {
    what: "Reading the tracks",
    method: "GET",
    path: `edits/${edit}/tracks`,
  });
  const names = tracks.map((item) => item.track);
  if (!names.includes(track))
    throw new Error(`Track "${track}" is missing. Play has: ${names.join(", ")}`);
}

/** Play takes only draft releases until the app is first published. */
const draftApp = (error: unknown) =>
  error instanceof Error && /status draft.*draft app/i.test(error.message);

async function commit(play: Play, edit: string, unsent: boolean): Promise<void> {
  const path = `edits/${edit}:commit?changesNotSentForReview=${unsent}`;
  try {
    await call(play, { what: "Committing the edit", method: "POST", path, once: true });
  } catch (error) {
    if (!(error instanceof Transient)) throw error;
    throw new Error(
      `The connection dropped on the commit (${error.message}). Check Play Console for the release before a new run.`,
      { cause: error },
    );
  }
}

export async function release(play: Play, job: Release): Promise<string[]> {
  const files = bundles(job.files);
  const { id } = await call<{ id: string }>(play, {
    what: "Creating the edit",
    method: "POST",
    path: "edits",
  });
  await checkTrack(play, id, job.track);
  const codes: string[] = [];
  for (const file of files) {
    console.log(`Uploading ${file}`);
    const { versionCode } = await upload<{ versionCode?: number }>(
      play,
      `edits/${id}/bundles`,
      file,
    );
    if (!versionCode) throw new Error(`Play gave ${file} no version code`);
    if (job.mapping)
      await upload(
        play,
        `edits/${id}/apks/${versionCode}/deobfuscationFiles/proguard`,
        job.mapping,
      );
    codes.push(String(versionCode));
  }
  const setTrack = (status: "completed" | "draft") =>
    call(play, {
      what: "Setting the track",
      method: "PUT",
      path: `edits/${id}/tracks/${job.track}`,
      body: {
        track: job.track,
        releases: [{ name: job.name, status, versionCodes: codes, releaseNotes: job.notes }],
      },
    });
  const publish = async (status: "completed" | "draft") => {
    await setTrack(status);
    await commit(play, id, job.unsent);
  };
  try {
    await publish("completed");
  } catch (error) {
    if (!draftApp(error)) throw error;
    // Play refused the commit, so the edit is still open and a second one is safe.
    await publish("draft");
    console.log(
      "::warning::The app is a draft, so the release is too. Publish it in Play Console.",
    );
  }
  return codes;
}
