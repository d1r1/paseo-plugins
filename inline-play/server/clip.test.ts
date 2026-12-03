import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { MAX_BYTES, readClip } from "./clip";
import { mp3Seconds, wavSeconds } from "./duration";

/** Mono 16-bit PCM WAV. */
function wav(dataBytes: number, rate = 8000, format = 1, declared = dataBytes): Buffer {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.write("WAVEfmt ", 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(format, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(0xffffffff, 28); // a false byte rate must not matter
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(declared, 40);
  return Buffer.concat([head, Buffer.alloc(dataBytes)]);
}
/** Silent MPEG 2 frames: 8 kbit/s at 16 kHz, 36 bytes and 36 ms each. */
const mp3 = (frames: number) =>
  Buffer.concat(Array.from({ length: frames }, () => Buffer.concat([Buffer.from("fff318c4", "hex"), Buffer.alloc(32)])));

let base: string;
let root: string;
beforeAll(async () => {
  base = await mkdtemp(path.join(tmpdir(), "inline-play-"));
  root = path.join(base, "ws");
  await mkdir(path.join(root, "audio", "dir.wav"), { recursive: true });
  await mkdir(path.join(base, "outside"));
  const files: Record<string, Buffer | string> = {
    "../outside/secret.wav": wav(800),
    "clip.wav": wav(800),
    "audio/Мой клип.mp3": mp3(10),
    "notes.txt": "text",
    "fake.wav": "this is not audio",
    "fake.mp3": "this is not audio",
    "empty.wav": "",
    "empty.mp3": "",
    "limit.wav": wav(MAX_BYTES - 44, 48000),
    "big.wav": wav(MAX_BYTES - 43, 48000),
    "long.wav": wav(8000 * 2 * 121),
    "long.mp3": mp3(3400),
  };
  for (const [name, data] of Object.entries(files)) await writeFile(path.join(root, name), data);
  await symlink(path.join(base, "outside/secret.wav"), path.join(root, "file-link.wav"));
  await symlink(path.join(root, "clip.wav"), path.join(root, "inner-link.wav"));
  await symlink(path.join(base, "outside"), path.join(root, "dir-link"));
  await symlink(root, path.join(base, "ws-link"));
  execFileSync("mkfifo", [path.join(root, "pipe.wav")]);
});
afterAll(() => rm(base, { recursive: true, force: true }));

test("reads audio at the root, in a folder, at the size limit and through a linked workspace", async () => {
  expect(await readClip(root, "clip.wav")).toEqual({ base64: wav(800).toString("base64"), mimeType: "audio/wav" });
  expect((await readClip(root, "audio/Мой клип.mp3")).mimeType).toBe("audio/mpeg");
  await readClip(root, "limit.wav");
  await readClip(path.join(base, "ws-link"), "clip.wav");
});
test.each(["../outside/secret.wav", "audio/../clip.wav", "./clip.wav", "/etc/clip.wav", "audio//x.wav", "..\\x.wav", "a\0.wav", "", ".."])(
  "refuses the path %j",
  (file) => expect(readClip(root, file)).rejects.toThrow("plain path"),
);
test.each([
  ["file-link.wav", "Symlinks"],
  ["inner-link.wav", "Symlinks"],
  ["dir-link/secret.wav", "Symlinks"],
  ["notes.txt", "Only .wav"],
  ["missing.wav", "ENOENT"],
  ["fake.wav", "not WAV"],
  ["fake.mp3", "not plain MP3"],
  ["empty.wav", "not WAV"],
  ["empty.mp3", "no sound"],
  ["big.wav", "over 5 MB"],
  ["long.wav", "over 120 seconds"],
  ["long.mp3", "over 120 seconds"],
  ["audio/dir.wav", "Not a regular file"],
  ["pipe.wav", "Not a regular file"],
])("refuses %s", (file, message) => expect(readClip(root, file)).rejects.toThrow(message));

test("measures WAV, also when streamed, and refuses compressed WAV", () => {
  expect(wavSeconds(wav(16000))).toBe(1);
  expect(wavSeconds(wav(16000, 8000, 1, 0xffffffff))).toBe(1);
  expect(() => wavSeconds(wav(16000, 8000, 0x11))).toThrow("Only PCM");
  expect(() => wavSeconds(wav(16000, 0))).toThrow("no sound");
});
test("measures MP3 across tags and refuses hidden data", () => {
  const id3 = Buffer.concat([Buffer.from("ID3\x04\0\0\0\0\x01\0", "latin1"), Buffer.alloc(128)]);
  const id3v1 = Buffer.concat([Buffer.from("TAG"), Buffer.alloc(125)]);
  expect(mp3Seconds(Buffer.concat([id3, mp3(10), id3, mp3(10), id3v1]))).toBeCloseTo(0.72);
  expect(mp3Seconds(Buffer.concat([mp3(10), Buffer.alloc(50)]))).toBeCloseTo(0.36);
  expect(() => mp3Seconds(Buffer.concat([mp3(2), Buffer.from("junk"), mp3(9)]))).toThrow("not plain MP3");
});
