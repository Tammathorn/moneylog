import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ADMIN, mockApi, renderApp } from "./helpers";

const row = (id: number, email: string, isActive: boolean, role = "USER") => ({ id, email, displayName: email, role, isActive, createdAt: "2026-11-14T00:00:00Z" });

describe("TEST-49 users page (AC-42)", () => {
  it("disables another user and shows the new status; no Disable on own row", async () => {
    mockApi({
      "GET /api/auth/me": { status: 200, body: { user: ADMIN } },
      "GET /api/admin/users": { status: 200, body: { users: [row(9, "admin@moneylog.test", true, "ADMIN"), row(2, "bob@moneylog.test", true)] } },
      "PATCH /api/admin/users/2": { status: 200, body: { user: row(2, "bob@moneylog.test", false) } },
    });
    renderApp("/admin/users");
    expect(await screen.findByTestId("status-bob@moneylog.test")).toHaveTextContent("Enabled");
    expect(screen.queryByRole("button", { name: "Disable admin@moneylog.test" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Disable bob@moneylog.test" }));
    expect(await screen.findByTestId("status-bob@moneylog.test")).toHaveTextContent("Disabled");
    expect(screen.getByRole("button", { name: "Enable bob@moneylog.test" })).toBeInTheDocument();
  });
});

// TEST-112 - F-16 FR-21 New user form, temporary password shown once (AC-81).
describe("TEST-112 new user form (AC-81)", () => {
  const TEMP = "Abcd2345Efgh6789"; // synthetic test value
  const list = { status: 200, body: { users: [row(9, "admin@moneylog.test", true, "ADMIN")] } };

  it("creates a User, shows the temporary password once and adds the row", async () => {
    const calls = mockApi({
      "GET /api/auth/me": { status: 200, body: { user: ADMIN } },
      "GET /api/admin/users": list,
      "POST /api/admin/users": { status: 201, body: { user: row(3, "carol@moneylog.test", true), temporaryPassword: TEMP } },
    });
    renderApp("/admin/users");
    await userEvent.click(await screen.findByRole("button", { name: "New user" }));
    await userEvent.type(screen.getByLabelText("E-mail"), "carol@moneylog.test");
    await userEvent.type(screen.getByLabelText("Display name"), "Carol New");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));

    expect(await screen.findByTestId("temporary-password")).toHaveTextContent(TEMP);
    expect(screen.getByText("Copy this password now. It will not be shown again.")).toBeInTheDocument();
    expect(screen.getByTestId("status-carol@moneylog.test")).toHaveTextContent("Enabled");
    expect(calls.find((c) => c.key === "POST /api/admin/users")?.body).toEqual({ email: "carol@moneylog.test", displayName: "Carol New", role: "USER" });

    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByTestId("temporary-password")).not.toBeInTheDocument();
    expect(screen.queryByText(TEMP)).not.toBeInTheDocument();
    expect(screen.getByTestId("status-carol@moneylog.test")).toBeInTheDocument();
  });

  it("shows server field errors and a taken e-mail, and shows no password", async () => {
    let attempt = 0;
    mockApi({
      "GET /api/auth/me": { status: 200, body: { user: ADMIN } },
      "GET /api/admin/users": list,
      "POST /api/admin/users": () => (attempt++ === 0
        ? { status: 400, body: { error: { code: "VALIDATION_FAILED", message: "Please correct the highlighted fields.", fields: { email: "Enter a valid e-mail address." } } } }
        : { status: 409, body: { error: { code: "EMAIL_TAKEN", message: "A user with this e-mail already exists." } } }),
    });
    renderApp("/admin/users");
    await userEvent.click(await screen.findByRole("button", { name: "New user" }));
    await userEvent.type(screen.getByLabelText("E-mail"), "bob");
    await userEvent.type(screen.getByLabelText("Display name"), "Bob Again");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("Enter a valid e-mail address.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("E-mail"), "@moneylog.test");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByText("A user with this e-mail already exists.")).toBeInTheDocument();
    expect(screen.queryByTestId("temporary-password")).not.toBeInTheDocument();
  });
});
