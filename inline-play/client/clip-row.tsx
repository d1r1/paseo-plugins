import { type PluginClientContext, type PluginTimelineItemProps, useRpc } from "@getpaseo/plugin/client";
import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { z } from "zod";
import { type clipRow, readClipRpc } from "../shared/clip";

type Props = PluginTimelineItemProps<z.output<typeof clipRow>>;

export function createClipRow(playAudio: PluginClientContext["playAudio"]) {
  return function ClipRow({ agentId, item, theme }: Props) {
    const readClip = useRpc(readClipRpc);
    const busy = useRef(false);
    const [playing, setPlaying] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { file, title } = item.data;

    const play = async () => {
      if (busy.current) return;
      busy.current = true;
      setPlaying(true);
      setError(null);
      try {
        await playAudio(await readClip({ agentId, file }));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        busy.current = false;
        setPlaying(false);
      }
    };

    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Play ${title}`}
          disabled={playing}
          onPress={play}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 8,
            backgroundColor: playing ? theme.colors.surface2 : theme.colors.accent,
          }}
        >
          <Text style={{ color: playing ? theme.colors.foreground : theme.colors.accentForeground }}>
            {playing ? "Playing…" : "Play"}
          </Text>
        </Pressable>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ color: theme.colors.foreground }}>{title}</Text>
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: error ? theme.colors.statusDanger : theme.colors.foregroundMuted }}
          >
            {error ?? file}
          </Text>
        </View>
      </View>
    );
  };
}
