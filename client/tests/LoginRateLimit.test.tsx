import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockApi, renderApp } from "./helpers";

// TEST-130 - F-17 NFR-12 sign-in page shows the 429 message (AC-86, BR-24, contract F-17 v1.3).
const LIMITED = "Too many sign-in attempts. Please try again later.";

describe("TEST-130 sign-in form after too many attempts (AC-86, BR-24)", () => {
  it("shows the server's 429 message, the same for a known and an unknown e-mail, and stays on the form", async () => {
    mockApi({
      "GET /api/auth/me": { status: 401, body: { error: { code: "AUTH_REQUIRED", message: "x" } } },
      "POST /api/auth/login": { status: 429, body: { error: { code: "TOO_MANY_ATTEMPTS", message: LIMITED } } },
    });
    renderApp("/login");
    const shown: string[] = [];
    for (const email of ["alice@moneylog.test", "nobody@moneylog.test"]) {
      const box = await screen.findByLabelText("E-mail");
      await userEvent.clear(box);
      await userEvent.type(box, email);
      await userEvent.clear(screen.getByLabelText("Password"));
      await userEvent.type(screen.getByLabelText("Password"), "Any-Pass-2026");
      await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(LIMITED);
      expect(alert.textContent).not.toContain(email);
      shown.push(alert.textContent ?? "");
    }
    expect(shown[0]).toBe(shown[1]);
    expect(shown[0]).not.toMatch(/exist|unknown|not found|registered/i);
    expect(screen.getByRole("heading", { name: "Sign in to MoneyLog" })).toBeInTheDocument();
  });
});
