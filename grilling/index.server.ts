import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createGrilling } from "./server/grilling";
import { submitAnswer } from "./shared/question";

export default function contribute(server: PluginServerContext) {
  const grilling = createGrilling();
  server.addHook("agent.open.before", async ({ request }) =>
    request.background ? request : { ...request, tools: [...request.tools, grilling.tool] },
  );
  server.addHook("agent.turn.after", ({ agent, outcome }, { paseo }) =>
    grilling.afterTurn(agent.id, outcome.kind, paseo),
  );
  server.handle(submitAnswer, (input, { paseo }) => grilling.submit(input, paseo));
  return () => {};
}
