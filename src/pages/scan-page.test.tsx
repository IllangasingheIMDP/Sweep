import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { describe, expect, it } from "vitest";

import { ScanPage } from "./scan-page";

const { previewResult } = vi.hoisted(() => ({
  previewResult: {
    folderPath: "/tmp/downloads",
    totalFiles: 2,
    matchedFiles: 1,
    unmatchedFiles: 1,
    items: [
      {
        path: "/tmp/downloads/movie.mp4",
        ruleId: 1,
        ruleName: "Videos",
        actions: [{ type: "MoveTo", value: "/tmp/videos" }],
      },
    ],
  },
}));

vi.mock("../lib/api", () => ({
  cancelManualScan: vi.fn().mockResolvedValue(true),
  executeManualScan: vi.fn().mockResolvedValue("run-1"),
  listRules: vi.fn().mockResolvedValue([
    {
      id: 1,
      name: "Videos",
      isActive: true,
      sourceDirectory: "/tmp/downloads",
      priority: 1,
      requireDeleteConfirmation: false,
      conditions: [{ type: "ExtensionEquals", value: "mp4" }],
      actions: [{ type: "MoveTo", value: "/tmp/videos" }],
      createdAt: "2026-04-09T10:00:00Z",
      updatedAt: "2026-04-09T10:00:00Z",
    },
  ]),
  pickDirectory: vi.fn().mockResolvedValue("/tmp/downloads"),
  previewManualScan: vi.fn().mockResolvedValue(previewResult),
  queryKeys: {
    rules: ["rules"],
    logs: ["logs"],
  },
}));

describe("ScanPage", () => {
  it("builds a preview and shows live progress state", async () => {
    const client = new QueryClient();
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={client}>
        <ScanPage
          engineEvents={{
            progressByRunId: {
              "run-1": {
                runId: "run-1",
                phase: "executing",
                total: 1,
                processed: 1,
                matched: 1,
                succeeded: 1,
                failed: 0,
                skipped: 0,
                currentPath: "/tmp/downloads/movie.mp4",
              },
            },
            finishedByRunId: {
              "run-1": {
                runId: "run-1",
                status: "completed",
                total: 1,
                processed: 1,
                matched: 1,
                succeeded: 1,
                failed: 0,
                skipped: 0,
              },
            },
            watchActivities: [],
            engineErrors: [],
          }}
          onExecutionFinished={vi.fn()}
        />
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole("button", { name: /select folder/i }));
    expect(await screen.findByText("/tmp/downloads")).toBeInTheDocument();

    await user.click(await screen.findByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /build preview/i }));

    expect(await screen.findByText("/tmp/downloads/movie.mp4")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /execute plan/i }));

    await waitFor(() => {
      expect(screen.getByText(/run progress/i)).toBeInTheDocument();
      expect(screen.getByText(/completed/i)).toBeInTheDocument();
    });
  });
});
