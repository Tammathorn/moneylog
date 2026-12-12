import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ADMIN, USER, mockApi, renderApp } from "./helpers";
import { todayBangkok } from "../src/money";

const thisYear = Number(todayBangkok().slice(0, 4));
const urls = (path: string) => (globalThis.fetch as unknown as { mock: { calls: [RequestInfo][] } }).mock.calls
  .map(([u]) => String(u)).filter((u) => u.startsWith(path));

// January: income and two categories. November: expenses only (negative net). Others empty.
function report(year: number) {
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: `${year}-${String(i + 1).padStart(2, "0")}`, incomeSatang: 0, expenseSatang: 0, netSatang: 0,
    topCategories: [] as { id: number; name: string; amountSatang: number }[],
  }));
  Object.assign(months[0], { incomeSatang: 2_500_000, expenseSatang: 50_000, netSatang: 2_450_000,
    topCategories: [{ id: 8, name: "Groceries", amountSatang: 30_000 }, { id: 7, name: "Dining", amountSatang: 20_000 }] });
  Object.assign(months[10], { expenseSatang: 100_000, netSatang: -100_000, topCategories: [{ id: 9, name: "Electricity", amountSatang: 100_000 }] });
  return { year, months, total: { incomeSatang: 2_500_000, expenseSatang: 150_000, netSatang: 2_350_000 } };
}
const routes = {
  "GET /api/auth/me": { status: 200, body: { user: USER } },
  "GET /api/reports/monthly": () => {
    const url = urls("/api/reports/monthly").at(-1)!;
    return { status: 200, body: report(Number(new URLSearchParams(url.split("?")[1]).get("year"))) };
  },
  "GET /api/accounts": { status: 200, body: { accounts: [] } },
  "GET /api/transactions": { status: 200, body: { items: [], total: 0 } },
};
const rowOf = (table: HTMLElement, name: string) => within(table).getByRole("link", { name }).closest("tr")!;

describe("TEST-119 monthly reports page (AC-82, AC-85)", () => {
  it("shows this year's 12 months and total, with bars for the expenses", async () => {
    mockApi(routes);
    renderApp("/reports");
    expect(await screen.findByRole("heading", { name: "Reports" })).toBeInTheDocument();
    const table = await screen.findByRole("table", { name: "Monthly report" });
    expect(urls("/api/reports/monthly")).toEqual([`/api/reports/monthly?year=${thisYear}`]);
    expect(within(table).getAllByRole("row")).toHaveLength(14); // header, 12 months, total
    expect(screen.getByLabelText("Year")).toHaveValue(String(thisYear));
    expect(within(screen.getByRole("navigation")).getByRole("link", { name: "Reports" })).toBeInTheDocument();

    const january = rowOf(table, `January ${thisYear}`);
    for (const text of ["฿25,000.00", "฿500.00", "฿24,500.00", "Groceries", "฿300.00", "Dining", "฿200.00"]) expect(january).toHaveTextContent(text);
    expect(january.querySelector<HTMLElement>(".bar")!.style.width).toBe("50%");

    const february = rowOf(table, `February ${thisYear}`);
    expect(within(february).getAllByText("฿0.00")).toHaveLength(3);
    expect(february.querySelector(".bar")).toBeNull();

    const november = rowOf(table, `November ${thisYear}`);
    expect(november).toHaveTextContent("-฿1,000.00 (negative)");
    expect(november.querySelector<HTMLElement>(".bar")!.style.width).toBe("100%");

    const total = within(table).getByText(`Total ${thisYear}`).closest("tr")!;
    for (const text of ["฿25,000.00", "฿1,500.00", "฿23,500.00"]) expect(total).toHaveTextContent(text);
  });

  it("loads the chosen year and opens History filtered to the pressed month", async () => {
    mockApi(routes);
    renderApp("/reports");
    await screen.findByRole("table", { name: "Monthly report" });
    const years = within(screen.getByLabelText("Year")).getAllByRole("option").map((o) => o.textContent);
    expect(years[0]).toBe(String(thisYear));
    expect(years.at(-1)).toBe("2000");

    await userEvent.selectOptions(screen.getByLabelText("Year"), "2024");
    await userEvent.click(await screen.findByRole("link", { name: "February 2024" }));
    expect(urls("/api/reports/monthly").at(-1)).toBe("/api/reports/monthly?year=2024");
    expect(await screen.findByRole("heading", { name: "History" })).toBeInTheDocument();
    await waitFor(() => expect(urls("/api/transactions").at(-1)).toBe("/api/transactions?from=2024-02-01&to=2024-02-29"));
    expect(screen.getByLabelText("From")).toHaveValue("2024-02-01");
    expect(screen.getByLabelText("To")).toHaveValue("2024-02-29");
  });

  it("shows the server's error", async () => {
    mockApi({ ...routes, "GET /api/reports/monthly": { status: 400, body: { error: { code: "VALIDATION_FAILED", message: "Please correct the highlighted fields.", fields: { year: "Enter a year from 2000 to this year." } } } } });
    renderApp("/reports");
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a year from 2000 to this year.");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("is not offered to an administrator", async () => {
    mockApi({ "GET /api/auth/me": { status: 200, body: { user: ADMIN } } });
    renderApp("/reports");
    expect(await screen.findByText("This page is not available for your role.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Reports" })).not.toBeInTheDocument();
    expect(urls("/api/reports")).toEqual([]);
  });
});
