import { describe, expect, it } from "vite-plus/test";

import {
  FIELDPANE_MCP_TOOL_NAMES,
  resolveFieldpaneMcpSummaryAction,
  resolveFieldpaneMcpToolDefinition,
  resolveFieldpaneMcpToolPresentation,
} from "./fieldpaneMcpToolPresentation.ts";

describe("resolveFieldpaneMcpToolPresentation", () => {
  it("recognizes every fieldpane tool across provider prefixes and completion suffixes", () => {
    for (const tool of FIELDPANE_MCP_TOOL_NAMES) {
      const presentation = resolveFieldpaneMcpToolPresentation(tool);
      for (const prefix of [
        "mcp__fieldpane__",
        "mcp__fieldpane_code__",
        "mcp__fieldpane-direct__",
        "fieldpane-code.",
        "fieldpane.",
        "fieldpane-direct.",
        "mcp__fieldpane_code_direct__",
        "fieldpane_code/",
        "fieldpane:",
        "mcp_fieldpane_",
        "fieldpane ",
        "fieldpane · ",
      ]) {
        expect(resolveFieldpaneMcpToolPresentation(`${prefix}${tool} completed`), tool).toEqual(
          presentation,
        );
      }
      expect(resolveFieldpaneMcpToolPresentation(`mcp__another-server__${tool}`), tool).toBeNull();
    }
  });

  it("matches OpenCode 2's per-thread server names, whose thread ids hold underscores", () => {
    expect(
      resolveFieldpaneMcpToolPresentation("fieldpane-thread_opencode2-adapter_delegate_task")
        ?.displayName,
    ).toBe("Delegate a child task");
    expect(
      resolveFieldpaneMcpToolPresentation("fieldpane-thread_opencode2-adapter_not_a_tool"),
    ).toBeNull();
  });
});

describe("resolveFieldpaneMcpToolDefinition", () => {
  it("labels an action tool call as the action it ran", () => {
    expect(
      resolveFieldpaneMcpToolDefinition("mcp__fieldpane__preview_act", { action: "type" })?.labels,
    ).toEqual(resolveFieldpaneMcpToolDefinition("preview_type")?.labels);
    expect(
      resolveFieldpaneMcpToolDefinition("fieldpane_thread_transfer", { action: "fork" })
        ?.displayName,
    ).toBe(resolveFieldpaneMcpToolDefinition("fieldpane_thread_fork")?.displayName);
    expect(resolveFieldpaneMcpToolDefinition("preview_act", { action: "unknown" })?.labels[2]).toBe(
      "Used",
    );
  });
});

describe("resolveFieldpaneMcpSummaryAction", () => {
  it("summarizes an action tool by the action each call ran", () => {
    expect(
      resolveFieldpaneMcpSummaryAction("mcp__fieldpane__fieldpane_queue", { action: "list" }),
    ).toBe("queue-list");
    expect(resolveFieldpaneMcpSummaryAction("fieldpane_queue", { action: "edit" })).toBe(
      "queue-edit",
    );
    expect(
      resolveFieldpaneMcpSummaryAction("fieldpane_thread_transfer", { action: "status" }),
    ).toBe("thread-transfers");
    expect(resolveFieldpaneMcpSummaryAction("fieldpane_thread_configure", {})).toBe(
      "thread-configuration",
    );
    expect(resolveFieldpaneMcpSummaryAction("schedule_task", { scheduledTaskId: "task-1" })).toBe(
      "schedule-update",
    );
    expect(resolveFieldpaneMcpSummaryAction("delegate_task", { task: "x" })).toBe("delegate");
  });
});
