import { runTool } from "./run";
import type { ToolRequest } from "./types";

self.addEventListener("message", async (event: MessageEvent<ToolRequest>) => {
  try { self.postMessage({ output: await runTool(event.data) }); }
  catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "The tool could not process this input." });
  }
});

