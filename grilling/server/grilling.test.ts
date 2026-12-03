import { expect, test, vi } from "vitest";
import { type Answer, question, type QuestionRow } from "../shared/question";
import { createGrilling, formatAnswer } from "./grilling";

const input = question.parse({
  question: "Where should the cache live?",
  options: [{ label: "In memory", detail: "Lost on restart" }, { label: "On disk" }],
  recommended: 2,
  reason: "It survives a restart",
});
const given: Answer = { option: 1, confidence: "low", reasoning: "Restarts are rare" };

/** One agent whose metadata outlives the plugin, as in the daemon. */
function setup() {
  const metadata: Record<string, unknown> = {};
  const rows = new Map<string, QuestionRow>();
  const send = vi.fn(async (_text: string, _options: unknown) => {});
  const append = vi.fn(async (item: { id: string; data: QuestionRow }) => void rows.set(item.id, item.data));
  const ref = (id: string) => ({
    refresh: async () => (id === "a" ? { agent: { metadata: { ...metadata } } } : null),
    setMetadata: async (patch: object) => void Object.assign(metadata, patch),
    send,
    timeline: { append },
  });
  const paseo = { agents: { ref } } as never;
  let grilling = createGrilling();
  const ask = () => grilling.tool.execute(input, { agent: { id: "a" } } as never) as { isError?: boolean };
  return {
    rows, send, append, ask,
    restart: () => void (grilling = createGrilling()),
    end: (outcome: "completed" | "failed" | "canceled" = "completed") => grilling.afterTurn("a", outcome, paseo),
    submit: (questionId: string, answer = given, agentId = "a") => grilling.submit({ agentId, questionId, answer }, paseo),
    last: () => [...rows.values()].at(-1)!,
  };
}

test("one question becomes one card and one queued answer to the agent that asked", async () => {
  const t = setup();
  t.ask();
  expect(t.rows.size).toBe(0);
  await t.end();
  await t.end();
  expect(t.rows.size).toBe(1);
  await t.submit(t.last().id);
  expect(t.send.mock.calls).toEqual([[formatAnswer(input, given), { activeTurnBehavior: "queue" }]]);
  expect(t.rows.size).toBe(1);
  expect(t.last().answer).toEqual(given);
});

test("the message carries every field", () => {
  expect(formatAnswer(input, given).split("\n")).toEqual([
    "Answer to your question card",
    "Question: Where should the cache live?",
    "Choice: 1. In memory",
    "Your recommendation: 2. On disk",
    "Confidence: low",
    "Reasoning: Restarts are rare",
  ]);
});

test("a second question in one turn and a recommendation without an option are refused", () => {
  const t = setup();
  expect(t.ask().isError).toBeUndefined();
  expect(t.ask().isError).toBe(true);
  const bad = createGrilling().tool.execute({ ...input, recommended: 3 }, { agent: { id: "a" } } as never);
  expect(bad).toMatchObject({ isError: true });
});

test.each(["failed", "canceled"] as const)("a %s turn shows no card", async (outcome) => {
  const t = setup();
  t.ask();
  await t.end(outcome);
  await t.end();
  expect(t.rows.size).toBe(0);
});

test("an answer goes once, also for a double press and after a restart", async () => {
  const t = setup();
  t.ask();
  await t.end();
  const { id } = t.last();
  const results = await Promise.allSettled([t.submit(id), t.submit(id)]);
  expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  t.restart();
  await expect(t.submit(id)).rejects.toThrow("already answered");
  expect(t.send).toHaveBeenCalledTimes(1);
});

test("an open question can be answered after a restart", async () => {
  const t = setup();
  t.ask();
  await t.end();
  t.restart();
  await t.submit(t.last().id);
  expect(t.send).toHaveBeenCalledTimes(1);
});

test("a failed send leaves the question open", async () => {
  const t = setup();
  t.ask();
  await t.end();
  t.send.mockRejectedValueOnce(new Error("offline"));
  await expect(t.submit(t.last().id)).rejects.toThrow("offline");
  expect(t.last().answer).toBeNull();
  await t.submit(t.last().id);
  expect(t.last().answer).toEqual(given);
});

test("a delivered answer is a success even when the card cannot redraw", async () => {
  const t = setup();
  vi.spyOn(console, "error").mockImplementation(() => {});
  t.ask();
  await t.end();
  t.append.mockRejectedValueOnce(new Error("gone"));
  await expect(t.submit(t.last().id)).resolves.toEqual({ sent: true });
});

test("an old card, an unknown agent and an unknown option are refused", async () => {
  const t = setup();
  t.ask();
  await t.end();
  const old = t.last().id;
  t.ask();
  await t.end();
  await expect(t.submit(old)).rejects.toThrow("newer question");
  await expect(t.submit(t.last().id, given, "b")).rejects.toThrow("Unknown agent");
  await expect(t.submit(t.last().id, { ...given, option: 3 })).rejects.toThrow("Unknown option");
  expect(t.send).not.toHaveBeenCalled();
});
