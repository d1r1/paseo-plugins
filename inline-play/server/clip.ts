import { constants } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import path from "node:path";
import { mp3Seconds, wavSeconds } from "./duration";

export const MAX_BYTES = 5 * 1024 * 1024;
/** Paseo's player has no stop button, and a small MP3 can decode to hours of sound. */
export const MAX_SECONDS = 120;

const TYPES = {
  ".wav": { mimeType: "audio/wav", seconds: wavSeconds },
  ".mp3": { mimeType: "audio/mpeg", seconds: mp3Seconds },
} as const;

/** Reads one short audio file inside `workspace`, the originating agent's directory. */
export async function readClip(workspace: string, file: string) {
  const parts = file.split("/");
  if (/[\\\0]/.test(file) || parts.some((part) => part === "" || part === "." || part === "..")) {
    throw new Error("Use a plain path relative to the workspace, such as audio/clip.mp3");
  }
  const type = TYPES[path.extname(file).toLowerCase() as keyof typeof TYPES];
  if (!type) throw new Error("Only .wav and .mp3 files can be played");

  const root = await realpath(workspace);
  const target = path.join(root, ...parts);
  // NOFOLLOW refuses a symlink at the end; NONBLOCK keeps a FIFO from hanging the open.
  const handle = await open(
    target,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  ).catch((cause: NodeJS.ErrnoException) => {
    throw new Error(
      cause.code === "ELOOP" ? "Symlinks are not allowed" : `Cannot open ${file} (${cause.code})`,
    );
  });
  try {
    const info = await handle.stat();
    if (!info.isFile()) throw new Error("Not a regular file");

    // NOFOLLOW covers only the last part, so every directory on the way is checked too.
    let current = root;
    for (const part of parts) {
      current = path.join(current, part);
      const entry = await lstat(current);
      if (entry.isSymbolicLink()) throw new Error("Symlinks are not allowed");
      if (current === target && (entry.ino !== info.ino || entry.dev !== info.dev)) {
        throw new Error("The file changed while it was being read");
      }
    }

    if (info.size > MAX_BYTES) throw new Error(`The file is over ${MAX_BYTES / 1024 / 1024} MB`);
    // One byte more than the stat said, so a file that is still growing is refused.
    const buffer = Buffer.alloc(info.size + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, length);
      if (bytesRead === 0) break;
      length += bytesRead;
    }
    if (length !== info.size) throw new Error("The file changed while it was being read");
    const bytes = buffer.subarray(0, length);
    if (type.seconds(bytes) > MAX_SECONDS) throw new Error(`The audio is over ${MAX_SECONDS} seconds`);
    return { base64: bytes.toString("base64"), mimeType: type.mimeType };
  } finally {
    await handle.close();
  }
}
