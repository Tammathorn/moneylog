import AxeBuilder from "@axe-core/playwright";
import { expect, request, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { PASSWORD, signIn, today } from "./support";

// NFR-11 / AC-88 (Issue #73). Measurement rules N-1 - N-4: docs/sprints/sprint-3/F-17-hardening.md.
const WIDTHS = [390, 834, 1280] as const;
const BASE = "http://localhost:5173";
const WRITE = { headers: { Origin: BASE } };
const USER = "bob@moneylog.test";
const ADMIN = "admin@moneylog.test";

type Who = "user" | "admin" | "forced" | null;
type State = Awaited<ReturnType<APIRequestContext["storageState"]>>;
const sessions = new Map<string, { api: APIRequestContext; state: State }>();
const created: number[] = [];
let detailId = 0;
let spareId = 0; // TEST-133: an unused account, so that the Delete confirmation can be opened
let forced: { email: string; password: string } | null = null; // TEST-132: a user who must still change the temporary password
let newUsers = 0;

// One API session per user and worker; pages reuse its cookie instead of signing in each time.
async function session(email: string, password = PASSWORD) {
  let s = sessions.get(email);
  if (!s) {
    const api = await request.newContext({ baseURL: BASE });
    const res = await api.post("/api/auth/login", { ...WRITE, data: { email, password } });
    expect(res.status(), `sign in ${email}`).toBe(200);
    s = { api, state: await api.storageState() };
    sessions.set(email, s);
  }
  return s;
}

async function accountIds(api: APIRequestContext) {
  const list = (await (await api.get("/api/accounts")).json()).accounts as { id: number; name: string }[];
  return (name: string) => list.find((a) => a.name === name)!.id;
}

// Realistic data for bob (large amounts, a long description, both loan directions). Removed afterwards:
// later specs expect bob to have no transactions.
test.beforeAll(async () => {
  const { api } = await session(USER);
  const id = await accountIds(api);
  const post = async (kind: string, accountId: string, description: string, lines: [string, number][]) => {
    const res = await api.post("/api/transactions", { ...WRITE, data: {
      kind, accountId: id(accountId), date: today(), description, totalSatang: lines.reduce((s, [, n]) => s + n, 0),
      lines: lines.map(([name, amountSatang]) => ({ accountId: id(name), amountSatang })),
    } });
    expect(res.status(), description).toBe(201);
    created.push((await res.json()).transaction.id);
  };
  await post("RECEIPT", "KBank Savings", "Salary for November", [["Salary", 999_999_900]]);
  await post("PAYMENT", "KTC Credit Card", "Central World department store monthly shopping", [["Dining", 6_500_000], ["Groceries", 12_000_000], ["Electricity", 250_000]]);
  await post("PAYMENT", "KBank Savings", "Lend to Beam for the new laptop", [["Loan to Beam", 500_000]]);
  await post("RECEIPT", "KBank Savings", "Cash advance from the card", [["KTC Credit Card", 100_000]]);
  detailId = created[1];
});

test.afterAll(async () => {
  const user = sessions.get(USER);
  if (spareId) expect((await user!.api.delete(`/api/accounts/${spareId}`, WRITE)).ok(), "cleanup spare account").toBe(true);
  for (const txId of created.splice(0)) {
    const res = await user!.api.delete(`/api/transactions/${txId}`, WRITE);
    expect(res.ok(), `cleanup transaction ${txId}`).toBe(true);
  }
  for (const s of sessions.values()) await s.api.dispose();
  sessions.clear();
});

interface Screen { name: string; who: Who; open: (page: Page) => Promise<void>; controls: (page: Page) => Locator[] }

const nav = (page: Page, ...names: string[]) => [
  ...names.map((n) => page.getByRole("navigation").getByRole("link", { name: n, exact: true })),
  page.getByRole("link", { name: "Change password" }), page.getByRole("button", { name: "Sign out" }),
];
const userNav = (page: Page) => nav(page, "Overview", "Accounts", "New transaction", "History", "Loans");
const heading = async (page: Page, path: string, name: string | RegExp) => {
  await page.goto(path);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
};
const byLabel = (page: Page, ...labels: string[]) => labels.map((l) => page.getByLabel(l, { exact: true }));
const buttons = (page: Page, ...names: string[]) => names.map((name) => page.getByRole("button", { name, exact: true }));

const SCREENS: Screen[] = [
  { name: "Sign in", who: null, open: (p) => heading(p, "/login", "Sign in to MoneyLog"),
    controls: (p) => [...byLabel(p, "E-mail", "Password"), ...buttons(p, "Sign in")] },
  { name: "Overview", who: "user", open: async (p) => { await heading(p, "/", "Overview"); await expect(p.getByTestId("net")).toBeVisible(); },
    controls: (p) => [...userNav(p), ...byLabel(p, "From", "To"), ...buttons(p, "Apply", "Clear"), p.getByRole("main").getByRole("link", { name: "New transaction" })] },
  { name: "Accounts", who: "user", open: async (p) => { await heading(p, "/accounts", "Accounts"); await expect(p.getByTestId("balance-Wallet")).toBeVisible(); },
    controls: (p) => [...userNav(p), ...buttons(p, "New account", "Set opening balance for KBank Savings", "Rename Wallet", "Archive Wallet")] },
  { name: "Accounts with forms open", who: "user", open: async (p) => {
      await heading(p, "/accounts", "Accounts");
      await p.getByRole("button", { name: "New account" }).click();
      await p.getByRole("button", { name: "Set opening balance for KBank Savings" }).click();
    },
    controls: (p) => [...byLabel(p, "Account name", "Account type", "Subtype", "Opening amount", "Opening date"), ...buttons(p, "Create account", "Save")] },
  { name: "New transaction", who: "user", open: async (p) => {
      await heading(p, "/transactions/new", "New transaction");
      await p.getByRole("button", { name: "Add line" }).click();
    },
    controls: (p) => [...userNav(p), ...byLabel(p, "Paid from *", "Date *", "Total (THB) *", "Description", "Line 1 account", "Line 1 amount",
      "Line 1 note", "Line 2 account", "Line 2 amount", "Line 2 note"), ...buttons(p, "Payment / charge", "Money received", "Add line", "Save transaction")] },
  { name: "Transaction saved", who: "user", open: async (p) => {
      await heading(p, "/transactions/new", "New transaction");
      await p.getByLabel("Paid from *").selectOption({ label: "KTC Credit Card" });
      await p.getByLabel("Total (THB) *").fill("9999999");
      await p.getByLabel("Line 1 account").selectOption({ label: "Telecom" });
      await p.getByLabel("Line 1 amount").fill("9999999");
      await p.getByRole("button", { name: "Save transaction" }).click();
      await expect(p.getByRole("heading", { name: "Transaction saved" })).toBeVisible();
      const href = await p.getByRole("link", { name: "View transaction" }).getAttribute("href");
      created.push(Number(href!.split("/").pop()));
    },
    controls: (p) => [...userNav(p), p.getByRole("link", { name: "View transaction" }), ...buttons(p, "Record another")] },
  { name: "History", who: "user", open: async (p) => { await heading(p, "/transactions", "History"); await expect(p.getByRole("table", { name: "Transactions" })).toBeVisible(); },
    controls: (p) => [...userNav(p), ...byLabel(p, "From", "To", "Account", "Kind", "Text", "Min ฿", "Max ฿", "Favourites only"), ...buttons(p, "Apply", "Clear"),
      p.getByRole("button", { name: "Mark as favourite" }).first(), p.getByRole("table", { name: "Transactions" }).getByRole("link").first()] },
  { name: "Transaction detail", who: "user", open: async (p) => { await heading(p, `/transactions/${detailId}`, /Payment/); },
    controls: (p) => [...userNav(p), p.getByRole("link", { name: "Edit" }), p.getByRole("link", { name: "Duplicate" }), ...buttons(p, "Delete", "Mark as favourite")] },
  { name: "Transaction detail, delete confirmation", who: "user", open: async (p) => {
      await heading(p, `/transactions/${detailId}`, /Payment/);
      await p.getByRole("button", { name: "Delete", exact: true }).click();
    },
    controls: (p) => buttons(p, "Confirm delete", "Cancel") },
  { name: "Edit transaction", who: "user", open: async (p) => { await heading(p, `/transactions/${detailId}/edit`, "Edit transaction"); await expect(p.getByLabel("Line 3 amount")).toBeVisible(); },
    controls: (p) => [...userNav(p), ...byLabel(p, "Paid from *", "Date *", "Total (THB) *", "Line 3 account", "Line 3 amount"), ...buttons(p, "Add line", "Save changes")] },
  { name: "Loans", who: "user", open: async (p) => { await heading(p, "/loans", "Loans"); await expect(p.getByRole("table", { name: "Loan to Beam history" })).toBeVisible(); },
    controls: (p) => [...userNav(p), p.getByText("Loan to Beam", { exact: true }), p.getByRole("link", { name: "Lend to Beam for the new laptop" })] },
  { name: "Change password", who: "user", open: (p) => heading(p, "/account/password", "Change password"),
    controls: (p) => [...userNav(p), ...byLabel(p, "Current password", "New password", "Repeat new password"), ...buttons(p, "Change password")] },
  { name: "Users (Administrator)", who: "admin", open: async (p) => { await heading(p, "/admin/users", "Users"); await expect(p.getByRole("table", { name: "Users" })).toBeVisible(); },
    controls: (p) => [...nav(p, "Users"), ...buttons(p, "Disable alice@moneylog.test", "Enable dave@moneylog.test")] },
];

// Users cannot be deleted, so these are created with the Administrator's API; the e2e database is reset on every run.
// A long but valid address, as real ones are: the panel and the table must wrap or scroll it, not widen the page.
const freshEmail = () => `nfr11.a.long.but.valid.address.for.the.layout.check.${Date.now()}.${newUsers++}@moneylog.test`;
async function forcedChange() {
  if (!forced) {
    const email = freshEmail();
    const res = await (await session(ADMIN)).api.post("/api/admin/users", { ...WRITE, data: { email, displayName: "Temporary Tester", role: "USER" } });
    expect(res.status(), "administrator creates a user").toBe(201);
    forced = { email, password: (await res.json()).temporaryPassword as string };
  }
  return session(forced.email, forced.password);
}
async function spareAccount(api: APIRequestContext) {
  if (!spareId) {
    const res = await api.post("/api/accounts", { ...WRITE, data: { name: "Spare category", type: "EXPENSE" } });
    expect(res.status(), "create the spare account").toBe(201);
    spareId = (await res.json()).account.id;
  }
}

async function show(page: Page, screen: Screen, width: number) {
  await page.context().clearCookies();
  if (screen.who) {
    const s = screen.who === "forced" ? await forcedChange() : await session(screen.who === "admin" ? ADMIN : USER);
    await page.context().addCookies(s.state.cookies);
  }
  await page.setViewportSize({ width, height: 860 });
  await screen.open(page);
}

// The page's own sideways scroll, with the outermost elements that stick out (not inside a scrolling table).
const overflow = (page: Page) => page.evaluate(() => {
  const root = document.documentElement;
  const out: string[] = [];
  if (root.scrollWidth > root.clientWidth) {
    const sticks = (e: Element) => e.getBoundingClientRect().right > root.clientWidth + 0.5;
    for (const e of Array.from(document.body.querySelectorAll("*"))) {
      if (!sticks(e) || e.closest(".table-scroll") || (e.parentElement !== document.body && e.parentElement && sticks(e.parentElement))) continue;
      const cls = typeof e.className === "string" && e.className ? `.${e.className.trim().replace(/\s+/g, ".")}` : "";
      const section = e.closest(".card, section")?.querySelector("h1, h2, summary span")?.textContent?.trim();
      const label = e.getAttribute("aria-label") ?? section;
      out.push(`<${e.tagName.toLowerCase()}${cls}>${label ? ` "${label}"` : ""} ends at ${Math.round(e.getBoundingClientRect().right)}px`);
    }
  }
  const inner = Array.from(document.querySelectorAll(".table-scroll")).filter((e) => e.scrollWidth > e.clientWidth)
    .map((e) => `table scrolls inside its card (${e.scrollWidth}px in ${e.clientWidth}px)`);
  return { scroll: root.scrollWidth, client: root.clientWidth, out: out.slice(0, 5), inner };
});

async function fits(page: Page, screen: Screen, id: string) {
    for (const width of WIDTHS) {
      await show(page, screen, width);
      const o = await overflow(page);
      for (const note of o.inner) console.log(`NOTE ${id} ${screen.name} @ ${width}px: ${note}`);
      expect.soft(o.scroll <= o.client ? [] : [`page is ${o.scroll}px wide in ${o.client}px`, ...o.out], `${screen.name} @ ${width}px: sideways page scroll`).toEqual([]);
      const cut: string[] = [];
      for (const control of screen.controls(page)) {
        if (!(await control.isVisible())) { cut.push(`${control}: not visible`); continue; }
        await control.scrollIntoViewIfNeeded();
        const box = (await control.boundingBox())!;
        if (box.x < -0.5 || box.x + box.width > width + 0.5) cut.push(`${control}: spans ${Math.round(box.x)}..${Math.round(box.x + box.width)}px`);
      }
      expect.soft(cut, `${screen.name} @ ${width}px: key controls outside the screen`).toEqual([]);
    }
}

async function axe(page: Page, screen: Screen, id: string) {
    for (const width of WIDTHS) {
      await show(page, screen, width);
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const line = (v: (typeof violations)[number]) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).slice(0, 6).join(" | ")} [${v.nodes.length}]`;
      const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      for (const v of violations.filter((v) => !serious.includes(v))) console.log(`NOTE ${id} ${screen.name} @ ${width}px: ${line(v)}`);
      expect.soft(serious.map(line), `${screen.name} @ ${width}px: serious axe findings`).toEqual([]);
    }
}

for (const screen of SCREENS) {
  test(`TEST-127 ${screen.name} fits 390, 834 and 1280 px (AC-88)`, ({ page }) => fits(page, screen, "TEST-127"));
  test(`TEST-128 ${screen.name} has no serious axe finding (AC-88)`, ({ page }) => axe(page, screen, "TEST-128"));

  test(`TEST-129 ${screen.name}: every control receives focus with Tab (AC-88)`, async ({ page }) => {
    for (const width of WIDTHS) {
      await show(page, screen, width);
      const total = await page.evaluate(() => {
        const all = Array.from(document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'))
          .filter((e) => !(e as HTMLButtonElement).disabled && e.getClientRects().length > 0);
        all.forEach((e, i) => e.setAttribute("data-kb", String(i)));
        (document.activeElement as HTMLElement | null)?.blur();
        return all.length;
      });
      expect(total).toBeGreaterThan(0);
      const seen = new Set<string>();
      // A date input holds three Tab stops, hence the generous limit.
      for (let i = 0; i < total * 4 + 10 && seen.size < total; i++) {
        await page.keyboard.press("Tab");
        const key = await page.evaluate(() => document.activeElement?.getAttribute("data-kb") ?? null);
        if (key !== null) seen.add(key);
      }
      const missed = await page.evaluate((reached) => Array.from(document.querySelectorAll("[data-kb]"))
        .filter((e) => !reached.includes(e.getAttribute("data-kb")!))
        .map((e) => `<${e.tagName.toLowerCase()}> "${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 60)}"`), [...seen]);
      expect.soft(missed, `${screen.name} @ ${width}px: not reachable with Tab`).toEqual([]);
    }
  });
}

// Follow-up for the screens added in Final (Issue #73): the same two checks as TEST-127 and TEST-128.
const FINAL: { id: string; screen: Screen }[] = [
  { id: "TEST-131", screen: { name: "Reports", who: "user", open: async (p) => { await heading(p, "/reports", "Reports"); await expect(p.getByRole("table", { name: "Monthly report" })).toBeVisible(); },
    controls: (p) => [...nav(p, "Overview", "Accounts", "New transaction", "History", "Loans", "Reports"), p.getByLabel("Year", { exact: true }), p.getByRole("table", { name: "Monthly report" }).getByRole("link").first()] } },
  { id: "TEST-132", screen: { name: "Users, new user form", who: "admin", open: async (p) => {
      await heading(p, "/admin/users", "Users");
      await p.getByRole("button", { name: "New user", exact: true }).click();
      await expect(p.getByRole("form", { name: "New user" })).toBeVisible();
    },
    controls: (p) => [...nav(p, "Users"), ...byLabel(p, "E-mail", "Display name"), ...buttons(p, "Create", "Cancel")] } },
  { id: "TEST-132", screen: { name: "Users, temporary password shown once", who: "admin", open: async (p) => {
      await heading(p, "/admin/users", "Users");
      await p.getByRole("button", { name: "New user", exact: true }).click();
      await p.getByLabel("E-mail", { exact: true }).fill(freshEmail());
      await p.getByLabel("Display name", { exact: true }).fill("Temporary Tester Longname Example");
      await p.getByRole("button", { name: "Create", exact: true }).click();
      await expect(p.getByTestId("temporary-password")).toBeVisible();
    },
    controls: (p) => [...nav(p, "Users"), p.getByTestId("temporary-password"), ...buttons(p, "Done")] } },
  { id: "TEST-132", screen: { name: "Change password, forced notice", who: "forced", open: async (p) => {
      await heading(p, "/account/password", "Change password");
      await expect(p.getByRole("alert").filter({ hasText: "You must change your temporary password" })).toBeVisible();
    },
    controls: (p) => [p.getByRole("alert").filter({ hasText: "You must change your temporary password" }), ...byLabel(p, "Current password", "New password", "Repeat new password"), ...buttons(p, "Change password")] } },
  { id: "TEST-133", screen: { name: "Accounts, delete confirmation", who: "user", open: async (p) => {
      await spareAccount((await session(USER)).api);
      await heading(p, "/accounts", "Accounts");
      await p.getByRole("button", { name: "Delete Spare category", exact: true }).click();
      await expect(p.getByRole("group", { name: "Confirm delete Spare category" })).toBeVisible();
    },
    controls: (p) => [p.getByRole("button", { name: "Confirm delete Spare category", exact: true }), p.getByRole("group", { name: "Confirm delete Spare category" }).getByRole("button", { name: "Cancel", exact: true })] } },
];
for (const { id, screen } of FINAL) {
  test(`${id} ${screen.name} fits 390, 834 and 1280 px (AC-88)`, ({ page }) => fits(page, screen, id));
  test(`${id} ${screen.name} has no serious axe finding (AC-88)`, ({ page }) => axe(page, screen, id));
}

// N-5, found by manual inspection (axe does not report it): the favourite star is a control icon (WCAG 1.4.11).
// Ratio of the star's colour to the first painted background behind it.
const contrast = (star: Locator) => star.evaluate((element) => {
  const parts = (colour: string) => colour.match(/[\d.]+/g)!.map(Number);
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  let background = [255, 255, 255];
  for (let node: Element | null = element; node; node = node.parentElement) {
    const c = parts(getComputedStyle(node).backgroundColor);
    if (c.length === 3 || c[3] > 0) { background = c; break; }
  }
  const [low, high] = [luminance(parts(getComputedStyle(element).color)), luminance(background)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
});

test("TEST-128 the favourite star has at least 3:1 contrast, unselected and selected (AC-88, N-5)", async ({ page }) => {
  const { api } = await session(USER);
  const favourite = async (isFavourite: boolean) =>
    expect((await api.put(`/api/transactions/${created[0]}/favourite`, { ...WRITE, data: { isFavourite } })).status()).toBe(200);
  await favourite(true);
  try {
    await show(page, SCREENS.find((s) => s.name === "History")!, 390);
    for (const name of ["Mark as favourite", "Remove from favourites"]) {
      const star = page.getByRole("button", { name }).first();
      for (const state of ["at rest", "hovered", "focused"]) {
        await page.mouse.move(0, 0);
        if (state === "hovered") await star.hover();
        if (state === "focused") await star.focus();
        const ratio = await contrast(star);
        console.log(`NOTE TEST-128 star "${name}" ${state}: ${ratio.toFixed(2)}:1`);
        expect.soft(ratio, `"${name}" ${state}: ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3);
      }
    }
  } finally {
    await favourite(false); // other checks expect no favourites
  }
});

// Keyboard only: Tab to the control, then type or press Enter. No mouse, no fill(), no selectOption().
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let i = 0; i < 80; i++) {
    if (await target.evaluate((e) => e === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`not reachable with Tab: ${target}`);
}
async function press(page: Page, target: Locator) {
  await tabTo(page, target);
  await page.keyboard.press("Enter");
}
async function enter(page: Page, target: Locator, text: string) {
  await tabTo(page, target);
  await page.keyboard.press("Control+a");
  await page.keyboard.type(text);
}
async function choose(page: Page, target: Locator, option: string) {
  await tabTo(page, target);
  await page.keyboard.type(option);
  await expect(target.locator("option:checked")).toHaveText(option);
}

const JOURNEY_ACCOUNT = "Keypad";
test.afterEach(async () => {
  if (!test.info().title.includes("keyboard only")) return;
  const { api } = await session(USER);
  const list = (await (await api.get("/api/accounts")).json()).accounts as { id: number; name: string }[];
  const account = list.find((a) => a.name === JOURNEY_ACCOUNT);
  if (!account) return;
  const left = (await (await api.get(`/api/transactions?accountId=${account.id}`)).json()).items as { id: number }[];
  for (const tx of left) expect((await api.delete(`/api/transactions/${tx.id}`, WRITE)).ok()).toBe(true);
  expect((await api.delete(`/api/accounts/${account.id}`, WRITE)).ok(), "cleanup journey account").toBe(true);
});

for (const width of [390, 1280]) {
  test(`TEST-129 the main journey completes with the keyboard only at ${width} px (AC-88)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    const menu = (name: string) => page.getByRole("navigation").getByRole("link", { name, exact: true });
    const button = (name: string) => page.getByRole("button", { name, exact: true });

    await page.goto("/login");
    await enter(page, page.getByLabel("E-mail"), USER);
    await enter(page, page.getByLabel("Password"), PASSWORD);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();

    await press(page, menu("Accounts"));
    await press(page, button("New account"));
    await enter(page, page.getByLabel("Account name"), JOURNEY_ACCOUNT);
    await press(page, button("Create account"));
    await press(page, button(`Set opening balance for ${JOURNEY_ACCOUNT}`));
    await enter(page, page.getByLabel("Opening amount"), "1000");
    await press(page, button("Save"));
    await expect(page.getByTestId(`balance-${JOURNEY_ACCOUNT}`)).toHaveText("฿1,000.00");

    await press(page, menu("New transaction"));
    await choose(page, page.getByLabel("Paid from *"), JOURNEY_ACCOUNT);
    await enter(page, page.getByLabel("Total (THB) *"), "150");
    await enter(page, page.getByLabel("Description"), "Keyboard journey");
    await choose(page, page.getByLabel("Line 1 account"), "Dining");
    await enter(page, page.getByLabel("Line 1 amount"), "100");
    await press(page, button("Add line"));
    await choose(page, page.getByLabel("Line 2 account"), "Groceries");
    await enter(page, page.getByLabel("Line 2 amount"), "50");
    await press(page, button("Save transaction"));
    await expect(page.getByRole("heading", { name: "Transaction saved" })).toBeVisible();

    await press(page, page.getByRole("link", { name: "View transaction" }));
    await expect(page.getByRole("table", { name: "Lines" })).toContainText("Groceries");
    await press(page, button("Delete"));
    await press(page, button("Confirm delete"));
    await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
    await press(page, menu("Overview"));
    await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
    await press(page, button("Sign out"));
    await expect(page.getByRole("heading", { name: "Sign in to MoneyLog" })).toBeVisible();
  });
}
