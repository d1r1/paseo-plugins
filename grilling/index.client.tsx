import type { PluginClientContext } from "@getpaseo/plugin/client";
import { QuestionCard } from "./client/question-card";
import { QUESTION_KIND, questionRow } from "./shared/question";

export default function contribute(client: PluginClientContext) {
  return client.addTimelineRenderer({
    kind: QUESTION_KIND,
    version: 1,
    schema: questionRow,
    Component: QuestionCard,
  });
}
