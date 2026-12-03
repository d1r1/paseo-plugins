import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const QUESTION_KIND = "grilling-question";

export const question = z.object({
  question: z.string().trim().min(1).max(1000),
  options: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(200),
        detail: z.string().trim().max(500).default("").describe("The consequence of this option, in one sentence"),
      }),
    )
    .min(2)
    .max(5),
  recommended: z.number().int().min(1).max(5).describe("Number of the option you recommend, counted from 1"),
  reason: z.string().trim().min(1).max(1000).describe("Why you recommend it"),
});

export const CONFIDENCE = ["low", "medium", "high"] as const;

export const answer = z.object({
  option: z.number().int().min(1).max(5),
  confidence: z.enum(CONFIDENCE),
  reasoning: z.string().trim().max(4000),
});

export const questionRow = question.extend({ id: z.string(), answer: answer.nullable() });

export type Question = z.output<typeof question>;
export type Answer = z.output<typeof answer>;
export type QuestionRow = z.output<typeof questionRow>;

export const submitAnswer = defineRpc({
  name: "answer.submit",
  input: z.object({ agentId: z.string(), questionId: z.string(), answer }),
  output: z.object({ sent: z.literal(true) }),
});
