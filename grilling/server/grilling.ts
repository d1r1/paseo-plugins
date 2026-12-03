import { defineAgentTool, type PluginHandlerContext } from "@getpaseo/plugin/server";
import { type Answer, type Question, type QuestionRow, QUESTION_KIND, question, questionRow } from "../shared/question";

type Paseo = PluginHandlerContext["paseo"];

/** The agent's latest question. Agent metadata survives a daemon restart, a plugin variable does not. */
const KEY = "grilling.question";

export function formatAnswer(asked: Question, given: Answer): string {
  return [
    "Answer to your question card",
    `Question: ${asked.question}`,
    `Choice: ${given.option}. ${asked.options[given.option - 1]?.label}`,
    `Your recommendation: ${asked.recommended}. ${asked.options[asked.recommended - 1]?.label}`,
    `Confidence: ${given.confidence}`,
    `Reasoning: ${given.reasoning || "(none)"}`,
  ].join("\n");
}

export function createGrilling() {
  /** Questions asked in the running turn, by agent id. */
  const asked = new Map<string, Question>();
  /** Agents whose answer is being sent now. */
  const sending = new Set<string>();

  const showRow = (paseo: Paseo, agentId: string, data: QuestionRow) =>
    paseo.agents.ref(agentId).timeline.append({
      type: "plugin",
      id: data.id,
      kind: QUESTION_KIND,
      version: 1,
      data,
    });

  const tool = defineAgentTool({
    name: "ask_question_card",
    title: "Ask one question",
    description:
      "Ask the user one question as a card in this chat: options, your recommendation and its reason. Use it " +
      "when the user asks to be grilled, or when you need them to choose between real alternatives before you go " +
      "on. Do not use it for facts you can look up, for yes/no confirmations or for open questions; write those " +
      "as plain text. One question per turn. The card appears after your reply, so end your turn right after this " +
      "call and do not repeat the question in text. The choice, the user's confidence and their reasoning arrive " +
      "as the next user message.",
    input: question,
    execute(input, { agent }) {
      if (input.recommended > input.options.length) {
        return { isError: true, text: "recommended must be the number of one of the options" };
      }
      if (asked.has(agent.id)) {
        return { isError: true, text: "You already asked a question in this turn. End your turn and wait for the answer." };
      }
      asked.set(agent.id, input);
      return { text: "The card will appear after your reply. End your turn now." };
    },
  });

  return {
    tool,

    /** Appended after the turn: Paseo folds rows that precede the final reply into the tools row. */
    async afterTurn(agentId: string, outcome: "completed" | "failed" | "canceled", paseo: Paseo) {
      const input = asked.get(agentId);
      asked.delete(agentId);
      if (!input || outcome !== "completed") return;
      const row: QuestionRow = { ...input, id: crypto.randomUUID(), answer: null };
      await paseo.agents.ref(agentId).setMetadata({ [KEY]: row });
      await showRow(paseo, agentId, row);
    },

    async submit(input: { agentId: string; questionId: string; answer: Answer }, paseo: Paseo) {
      const { agentId, questionId, answer } = input;
      if (sending.has(agentId)) throw new Error("This answer is already being sent");
      sending.add(agentId);
      try {
        const agent = paseo.agents.ref(agentId);
        const found = await agent.refresh();
        if (!found) throw new Error("Unknown agent");
        const stored = questionRow.safeParse(found.agent.metadata?.[KEY]);
        if (!stored.success || stored.data.id !== questionId) throw new Error("A newer question replaced this one");
        const row = stored.data;
        if (row.answer) throw new Error("This question is already answered");
        if (answer.option > row.options.length) throw new Error("Unknown option");

        // Marked before sending: a crash between the two must not let the answer go twice.
        const answered: QuestionRow = { ...row, answer };
        await agent.setMetadata({ [KEY]: answered });
        try {
          // Queue, because the default would interrupt a turn the user started meanwhile.
          await agent.send(formatAnswer(row, answer), { activeTurnBehavior: "queue" });
        } catch (cause) {
          await agent.setMetadata({ [KEY]: row });
          throw cause;
        }
        // The answer is delivered; a card that fails to redraw must not read as a failed submission.
        await showRow(paseo, agentId, answered).catch((cause) => console.error("Cannot update the card", cause));
        return { sent: true as const };
      } finally {
        sending.delete(agentId);
      }
    },
  };
}
