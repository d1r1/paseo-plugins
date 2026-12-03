import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const CLIP_KIND = "inline-clip";

export const clipRow = z.object({ file: z.string(), title: z.string() });

export const readClipRpc = defineRpc({
  name: "clip.read",
  input: z.object({ agentId: z.string(), file: z.string() }),
  output: z.object({ base64: z.string(), mimeType: z.enum(["audio/wav", "audio/mpeg"]) }),
});
