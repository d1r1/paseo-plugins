import { type PluginTimelineItemProps, useComposers, useRpc } from "@getpaseo/plugin/client";
import { useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { type Answer, CONFIDENCE, type QuestionRow, submitAnswer } from "../shared/question";

type Draft = { option?: number; confidence?: Answer["confidence"]; reasoning: string };

/** Unsent answers by question id. Scrolling the chat unmounts the card, and typed text must survive that. */
const drafts = new Map<string, Draft>();

export function QuestionCard({ agentId, item, theme }: PluginTimelineItemProps<QuestionRow>) {
  const { colors } = theme;
  const row = item.data;
  const submit = useRpc(submitAnswer);
  const [composer] = useComposers({ agentId });
  const [draft, setDraft] = useState<Draft>(() => drafts.get(row.id) ?? { reasoning: "" });
  const [sent, setSent] = useState<Answer>();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const busy = useRef(false);

  const answer = row.answer ?? sent ?? null;
  const shown: Draft = answer ?? draft;
  const locked = sending || answer !== null;
  const ready = !locked && draft.option !== undefined && draft.confidence !== undefined;

  const change = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch };
    drafts.set(row.id, next);
    setDraft(next);
  };

  const send = async () => {
    const { option, confidence, reasoning } = draft;
    if (busy.current || option === undefined || confidence === undefined) return;
    busy.current = true;
    setSending(true);
    setError(undefined);
    try {
      const given = { option, confidence, reasoning: reasoning.trim() };
      await submit({ agentId, questionId: row.id, answer: given });
      drafts.delete(row.id);
      setSent(given);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  const text = { color: colors.foreground };
  const muted = { color: colors.foregroundMuted };
  const box = (selected: boolean) => ({
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderColor: selected ? colors.accent : colors.border,
    backgroundColor: selected ? colors.surface2 : colors.surface0,
  });

  return (
    <View
      style={{ gap: 12, padding: 16, marginVertical: 8, borderWidth: 1, borderRadius: 12, borderColor: colors.border, backgroundColor: colors.surface1 }}
    >
      <Text style={[text, { fontSize: 16, fontWeight: "600" }]}>{row.question}</Text>

      <View accessibilityRole="radiogroup" accessibilityLabel="Options" style={{ gap: 8 }}>
        {row.options.map((option, index) => {
          const selected = shown.option === index + 1;
          return (
            <Pressable
              key={index}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: locked }}
              aria-checked={selected}
              disabled={locked}
              onPress={() => change({ option: index + 1 })}
              style={box(selected)}
            >
              <Text style={[text, { fontWeight: selected ? "600" : "400" }]}>
                {selected ? "● " : "○ "}
                {option.label}
                {row.recommended === index + 1 ? <Text style={{ color: colors.statusSuccess }}> · Recommended</Text> : null}
              </Text>
              {option.detail ? <Text style={muted}>{option.detail}</Text> : null}
            </Pressable>
          );
        })}
      </View>

      <Text style={muted}>Why the agent recommends option {row.recommended}: {row.reason}</Text>

      {answer ? (
        answer.reasoning ? <Text style={text}>Your reasoning: {answer.reasoning}</Text> : null
      ) : (
        <View style={{ gap: 8 }}>
          <TextInput
            accessibilityLabel="Your reasoning"
            multiline
            maxLength={4000}
            editable={!sending}
            value={draft.reasoning}
            onChangeText={(reasoning) => change({ reasoning })}
            placeholder="Think it through here (optional)"
            placeholderTextColor={colors.foregroundMuted}
            style={[text, box(false), { minHeight: 72, textAlignVertical: "top" }]}
          />
          {composer?.prompt.trim() ? (
            <Pressable
              accessibilityRole="button"
              disabled={sending}
              onPress={() => {
                // Dictation (Cmd+D, then Insert) only reaches Paseo's message box, so its text is moved from there.
                change({ reasoning: [draft.reasoning, composer.prompt.trim()].filter(Boolean).join("\n").slice(0, 4000) });
                composer.setPrompt("");
              }}
            >
              <Text style={{ color: colors.accent }}>Move text from the message box here</Text>
            </Pressable>
          ) : null}
        </View>
      )}

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Confidence"
        style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}
      >
        <Text style={muted}>Confidence</Text>
        {CONFIDENCE.map((level) => {
          const selected = shown.confidence === level;
          return (
            <Pressable
              key={level}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: locked }}
              aria-checked={selected}
              disabled={locked}
              onPress={() => change({ confidence: level })}
              style={box(selected)}
            >
              <Text style={text}>{level}</Text>
            </Pressable>
          );
        })}
      </View>

      {answer ? (
        <Text style={{ color: colors.statusSuccess }}>Answer sent</Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={send}
          style={{ alignSelf: "flex-start", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: ready ? colors.accent : colors.surface2 }}
        >
          <Text style={{ color: ready ? colors.accentForeground : colors.foregroundMuted }}>{sending ? "Sending…" : "Send answer"}</Text>
        </Pressable>
      )}
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.statusDanger }}>{error}</Text> : null}
    </View>
  );
}
