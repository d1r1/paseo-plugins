/** Seconds of sound in a PCM or float WAV. Throws when the bytes are anything else. */
export function wavSeconds(bytes: Buffer): number {
  const tag = (at: number) => bytes.toString("latin1", at, at + 4);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("The file is not WAV audio");
  let bytesPerSecond = 0;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = bytes.readUInt32LE(at + 4);
    const body = at + 8;
    if (tag(at) === "fmt " && size >= 16 && body + 16 <= bytes.length) {
      // 1 is PCM, 3 is float, 0xfffe is their extensible form. Compressed WAV has no fixed byte rate.
      if (![1, 3, 0xfffe].includes(bytes.readUInt16LE(body))) throw new Error("Only PCM WAV can be played");
      // Computed, not read: the byte rate field can disagree with the format.
      bytesPerSecond =
        (bytes.readUInt16LE(body + 2) * bytes.readUInt32LE(body + 4) * bytes.readUInt16LE(body + 14)) / 8;
    }
    if (tag(at) === "data") {
      // A streamed WAV declares a size larger than the file.
      const length = Math.min(size, bytes.length - body);
      if (!bytesPerSecond || !length) break;
      return length / bytesPerSecond;
    }
    at = body + size + (size % 2);
  }
  throw new Error("The WAV file has no sound data");
}

const KBPS_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const KBPS_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const RATES = [44100, 48000, 32000];

/** Seconds of sound in an MP3, counted frame by frame. Throws when anything but frames and ID3 tags is inside. */
export function mp3Seconds(bytes: Buffer): number {
  let seconds = 0;
  let at = 0;
  while (at + 4 <= bytes.length) {
    const tag = bytes.toString("latin1", at, at + 3);
    if (tag === "ID3" && at + 10 <= bytes.length) {
      const size = [6, 7, 8, 9].reduce((sum, i) => sum * 128 + (bytes[at + i]! & 0x7f), 0);
      at += 10 + size + (bytes[at + 5]! & 0x10 ? 10 : 0);
      continue;
    }
    if (tag === "TAG" && at + 128 === bytes.length) break;
    const header = bytes.readUInt32BE(at);
    const version = (header >>> 19) & 3; // 3 is MPEG 1, 2 is MPEG 2, 0 is MPEG 2.5
    const kbps = (version === 3 ? KBPS_V1 : KBPS_V2)[(header >>> 12) & 15];
    const baseRate = RATES[(header >>> 10) & 3];
    const isLayer3 = header >>> 21 === 0x7ff && version !== 1 && ((header >>> 17) & 3) === 1;
    if (!isLayer3 || !kbps || !baseRate) {
      if (seconds && bytes.subarray(at).every((byte) => byte === 0)) break; // padding at the end
      throw new Error("The file is not plain MP3 audio");
    }
    const rate = version === 3 ? baseRate : version === 2 ? baseRate / 2 : baseRate / 4;
    const samples = version === 3 ? 1152 : 576;
    at += Math.floor(((samples / 8) * kbps * 1000) / rate) + ((header >>> 9) & 1);
    seconds += samples / rate;
  }
  if (!seconds) throw new Error("The MP3 file has no sound data");
  return seconds;
}
