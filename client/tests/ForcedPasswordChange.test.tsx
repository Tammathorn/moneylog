import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { USER, mockApi, renderApp } from "./helpers";

// TEST-112 - F-16 FR-21 forced change at first sign-in (AC-81).
const FLAGGED = { ...USER, mustChangePassword: true };
const NOTICE = "You must change your temporary password before you continue.";
const EMPTY_SUMMARY = {
  cash: { totalSatang: 0, accounts: [] }, debt: { totalSatang: 0, accounts: [] }, loansGiven: { totalSatang: 0, accounts: [] },
  incomeSatang: 0, expenseSatang: 0, netSatang: 0, categorySpending: [], range: { from: null, to: null },
};

describe("TEST-112 forced password change (AC-81)", () => {
  it("sends a flagged user from every page to Change password, then lets them in after the change", async () => {
    mockApi({
      "GET /api/auth/me": { status: 200, body: { user: FLAGGED } },
      "PUT /api/auth/password": { status: 200, body: { ok: true } },
      "GET /api/summary": { status: 200, body: EMPTY_SUMMARY },
    });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Change password" })).toBeInTheDocument();
    expect(screen.getByText(NOTICE)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", { name: "Accounts" }));
    expect(screen.getByRole("heading", { name: "Change password" })).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Current password"), "Abcd2345Efgh6789");
    await userEvent.type(screen.getByLabelText("New password"), "Chosen-By-Carol-2026");
    await userEvent.type(screen.getByLabelText("Repeat new password"), "Chosen-By-Carol-2026");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));
    expect(await screen.findByText("Your password was changed. Other devices were signed out.")).toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", { name: "Overview" }));
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeInTheDocument();
  });

  it("does not redirect a user without the flag", async () => {
    mockApi({ "GET /api/auth/me": { status: 200, body: { user: USER } }, "GET /api/summary": { status: 200, body: EMPTY_SUMMARY } });
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeInTheDocument();
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
  });
});
