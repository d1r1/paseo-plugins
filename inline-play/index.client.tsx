import type { PluginClientContext } from "@getpaseo/plugin/client";
import { createClipRow } from "./client/clip-row";
import { CLIP_KIND, clipRow } from "./shared/clip";

export default function contribute(client: PluginClientContext) {
  return client.addTimelineRenderer({
    kind: CLIP_KIND,
    version: 1,
    schema: clipRow,
    Component: createClipRow((source) => client.playAudio(source)),
  });
}
