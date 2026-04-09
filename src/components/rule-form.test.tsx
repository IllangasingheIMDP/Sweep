import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { describe, expect, it } from "vitest";

import { RuleForm } from "./rule-form";

vi.mock("../lib/api", () => ({
  pickDirectory: vi.fn(),
}));

describe("RuleForm", () => {
  it("serializes condition and action payloads for save", async () => {
    const user = userEvent.setup();
    const onSubmitRule = vi.fn().mockResolvedValue(undefined);

    render(
      <RuleForm
        initialRule={null}
        isSaving={false}
        onCancelEdit={vi.fn()}
        onSubmitRule={onSubmitRule}
      />,
    );

    await user.type(screen.getByPlaceholderText("Sort TV episodes"), "Video moves");
    await user.type(screen.getByPlaceholderText("/home/name/Downloads"), "/tmp/downloads");
    await user.clear(screen.getByDisplayValue("100"));
    await user.type(screen.getByRole("spinbutton"), "10");
    await user.type(screen.getByPlaceholderText("mp4"), "mp4");
    await user.type(screen.getByPlaceholderText("/home/name/Videos"), "/tmp/videos");
    await user.click(screen.getByRole("button", { name: /save rule/i }));

    await waitFor(() => {
      expect(onSubmitRule).toHaveBeenCalledWith(
        {
          name: "Video moves",
          isActive: true,
          sourceDirectory: "/tmp/downloads",
          priority: 10,
          requireDeleteConfirmation: false,
          conditions: [{ type: "ExtensionEquals", value: "mp4" }],
          actions: [{ type: "MoveTo", value: "/tmp/videos" }],
        },
        undefined,
      );
    });
  });

  it("requires the delete safeguard when delete is selected", async () => {
    const user = userEvent.setup();

    render(
      <RuleForm
        initialRule={null}
        isSaving={false}
        onCancelEdit={vi.fn()}
        onSubmitRule={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    await user.type(screen.getByPlaceholderText("Sort TV episodes"), "Delete leftovers");
    await user.type(screen.getByPlaceholderText("/home/name/Downloads"), "/tmp/downloads");
    await user.type(screen.getByPlaceholderText("mp4"), "tmp");
    await user.selectOptions(screen.getAllByRole("combobox")[1], "Delete");
    await user.click(screen.getByRole("button", { name: /save rule/i }));

    expect(await screen.findByText(/delete rules need the delete confirmation safety toggle/i)).toBeInTheDocument();
  });
});
