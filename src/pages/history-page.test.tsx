import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { describe, expect, it } from "vitest";

import { HistoryPage } from "./history-page";

vi.mock("../lib/api", () => ({
  listLogs: vi.fn().mockResolvedValue([
    {
      id: 1,
      timestamp: "2026-04-09T10:00:00Z",
      ruleId: 7,
      ruleName: "Videos",
      originalPath: "/tmp/downloads/movie.mp4",
      newPath: "/tmp/videos/movie.mp4",
      actionType: "move",
      status: "success",
      message: "Moved file",
      trigger: "manual_scan",
    },
    {
      id: 2,
      timestamp: "2026-04-09T11:00:00Z",
      ruleId: 8,
      ruleName: "Cleanup",
      originalPath: "/tmp/downloads/temp.log",
      newPath: null,
      actionType: "delete",
      status: "error",
      message: "Permission denied",
      trigger: "watch_event",
    },
  ]),
  queryKeys: {
    logs: ["logs"],
  },
}));

describe("HistoryPage", () => {
  it("filters the log table by search term", async () => {
    const client = new QueryClient();
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={client}>
        <HistoryPage />
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/SQLite-backed audit trail/i)).toBeInTheDocument();
    await user.type(screen.getByPlaceholderText(/search by rule/i), "permission");

    expect(await screen.findByText(/Permission denied/i)).toBeInTheDocument();
    expect(screen.queryByText(/^Videos$/)).not.toBeInTheDocument();
  });
});
