import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodeReadline from "node:readline";
import * as NodeURL from "node:url";
import * as NodeUtil from "node:util";

const [, , role, file] = process.argv;
const sessionId = "review-scenario";
const execute = NodeUtil.promisify(NodeChildProcess.execFile);
const cli = NodeURL.fileURLToPath(new URL("../../../apps/server/src/bin.ts", import.meta.url));

function send(message) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
}

function update(event) {
  send({ method: "session/update", params: { sessionId, update: event } });
}

async function metadata(input) {
  const { stdout } = await execute(process.execPath, [
    cli,
    "acp-mcp-call",
    "fieldpane_thread_update",
    JSON.stringify(input),
  ]);
  const result = JSON.parse(stdout);
  if (result.isError) throw new Error(result.content[0]?.text);
  return result.structuredContent ?? JSON.parse(result.content[0].text);
}

async function respond(prompt) {
  if (role === "review" || prompt.includes("Inspect only the supplied evidence.")) {
    if (
      await NodeFSP.stat(file + ".review-unavailable").then(
        () => true,
        () => false,
      )
    ) {
      return "Review provider unavailable.";
    }
    const findings = prompt.includes("return a - b")
      ? [
          {
            title: "Addition subtracts its second argument",
            explanation: "Adding two positive amounts produces a smaller total.",
            evidence: "add(3, 2) returns 1.",
            location: "math.js:1",
          },
        ]
      : [];
    return JSON.stringify({ findings });
  }
  const fix = prompt.includes("Review finding ID:");
  if (fix) {
    const { reviewer } = await metadata({ action: "read_reviewer" });
    const finding = reviewer.findings.find(
      (item) => item.status === "open" && prompt.includes(item.id),
    );
    if (!finding) throw new Error("Open finding was missing from the coding turn.");
    await NodeFSP.writeFile(file, "export const add = (a,b) => { return a + b; };\n");
    await metadata({
      action: "reviewer",
      reviewer: {
        type: "resolve",
        id: finding.id,
        status: "fixed",
        reason: "Verified add(3, 2) returns 5.",
      },
    });
  } else {
    await NodeFSP.writeFile(file, "export const add = (a,b) => { return a - b; };\n");
  }
  update({
    sessionUpdate: "tool_call",
    toolCallId: "edit",
    title: "Edit math.js",
    kind: "edit",
    status: "completed",
    locations: [{ path: file }],
  });
  return fix ? "Fixed addition." : "Implemented addition.";
}

for await (const line of NodeReadline.createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) continue;
  switch (method) {
    case "initialize":
      send({
        id,
        result: {
          protocolVersion: 1,
          agentInfo: { name: "review-fixture", version: "1" },
          agentCapabilities: {},
          authMethods: [],
        },
      });
      break;
    case "session/new":
      send({ id, result: { sessionId } });
      break;
    case "session/prompt": {
      const text = await respond(params.prompt.map((block) => block.text ?? "").join(""));
      update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text } });
      send({ id, result: { stopReason: "end_turn" } });
      break;
    }
    default:
      send({ id, error: { code: -32601, message: "Method not found" } });
  }
}
