import { defineAgentTool, type PluginServerContext } from "@getpaseo/plugin/server";
import { z } from "zod";
import { MAX_SECONDS, readClip } from "./server/clip";
import { CLIP_KIND, readClipRpc } from "./shared/clip";

export default function contribute(server: PluginServerContext) {
  /** Clips shown during the running turn, by agent id. */
  const pending = new Map<string, { file: string; title: string }[]>();

  const showAudio = defineAgentTool({
    name: "show_audio",
    title: "Show audio",
    description:
      `Show a WAV or MP3 file from your workspace, up to ${MAX_SECONDS} seconds and 5 MB, to the user ` +
      "as a Play button in this chat. The button appears after your reply. It never plays by itself.",
    input: z.object({
      file: z.string().describe("Path relative to your working directory, such as audio/clip.mp3"),
      title: z.string().min(1).max(80).describe("Short label beside the Play button"),
    }),
    async execute({ file, title }, { agent }) {
      await readClip(agent.cwd, file);
      pending.set(agent.id, [...(pending.get(agent.id) ?? []), { file, title }]);
      return { text: `A Play button for ${file} will appear after your reply.` };
    },
  });

  server.addHook("agent.open.before", async ({ request }) => ({
    ...request,
    tools: [...request.tools, showAudio],
  }));

  // Appended after the turn: Paseo folds rows that precede the final reply into the tools row.
  server.addHook("agent.turn.after", async ({ agent }, { paseo }) => {
    const clips = pending.get(agent.id) ?? [];
    pending.delete(agent.id);
    for (const data of clips) {
      await paseo.agents.ref(agent.id).timeline.append({
        type: "plugin",
        id: `clip-${crypto.randomUUID()}`,
        kind: CLIP_KIND,
        version: 1,
        data,
      });
    }
  });

  // The client names only the agent; the directory comes from the daemon, and every check runs again.
  server.handle(readClipRpc, async ({ agentId, file }, { paseo }) => {
    const found = await paseo.agents.ref(agentId).refresh();
    if (!found) throw new Error("Unknown agent");
    return readClip(found.agent.cwd, file);
  });

  return () => {};
}
