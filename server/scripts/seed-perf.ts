import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password.js";

const TRANSACTION_COUNT = 2_000;
const PERF_DISPLAY_NAME = "MoneyLog Performance Test";
const ALLOWED_DATABASES = new Set(["moneylog_test", "moneylog_e2e", "moneylog_perf"]);

function readConfig() {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error("Set DATABASE_URL to a loopback PostgreSQL database named moneylog_test, moneylog_e2e or moneylog_perf.");
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const database = decodeURIComponent(parsed.pathname.slice(1));
  if (!["localhost", "127.0.0.1", "::1"].includes(host) || !ALLOWED_DATABASES.has(database)) {
    throw new Error("Refusing non-local or non-test database. Use a loopback URL and moneylog_test, moneylog_e2e or moneylog_perf.");
  }

  const email = process.env.PERF_EMAIL?.trim().toLowerCase() ?? "";
  const password = process.env.PERF_PASSWORD ?? "";
  if (!/^[^\s@]+@moneylog\.test$/.test(email)) throw new Error("PERF_EMAIL must use the reserved @moneylog.test domain.");
  if (password.length < 12) throw new Error("PERF_PASSWORD must be set (12+ characters); its value is never printed.");
  return { database, email, password };
}

async function main() {
  const config = readConfig();
  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findUnique({ where: { email: config.email }, select: { id: true, role: true, displayName: true } });
    if (existing && (existing.role !== "USER" || existing.displayName !== PERF_DISPLAY_NAME)) {
      throw new Error("Refusing to replace a user that is not marked as the synthetic performance account.");
    }

    const result = await prisma.$transaction(async (db) => {
      if (existing) {
        await db.session.deleteMany({ where: { userId: existing.id } });
        await db.moneyTransaction.deleteMany({ where: { userId: existing.id } });
        await db.account.deleteMany({ where: { userId: existing.id } });
        await db.user.delete({ where: { id: existing.id } });
      }

      const user = await db.user.create({ data: {
        email: config.email,
        displayName: PERF_DISPLAY_NAME,
        role: "USER",
        passwordHash: hashPassword(config.password),
      } });
      const cash = await db.account.create({ data: { userId: user.id, name: "Performance Cash", type: "CASH", subtype: "BANK" } });
      const income = await db.account.create({ data: { userId: user.id, name: "Performance Income", type: "INCOME" } });
      const expense = await db.account.create({ data: { userId: user.id, name: "Performance Expense", type: "EXPENSE" } });

      const transactions = Array.from({ length: TRANSACTION_COUNT }, (_, index) => ({
        userId: user.id,
        kind: index % 2 === 0 ? "PAYMENT" as const : "RECEIPT" as const,
        accountId: cash.id,
        date: new Date(Date.UTC(2024 + (index % 3), Math.floor((index % 360) / 30), (index % 28) + 1)),
        totalSatang: 100_000 + (index % 25_000),
        description: `Performance transaction ${index + 1}`,
      }));
      const created = await db.moneyTransaction.createManyAndReturn({ data: transactions, select: { id: true, kind: true, totalSatang: true } });
      await db.transactionLine.createMany({ data: created.map((transaction) => ({
        transactionId: transaction.id,
        accountId: transaction.kind === "PAYMENT" ? expense.id : income.id,
        amountSatang: transaction.totalSatang,
      })) });

      const transactionCount = await db.moneyTransaction.count({ where: { userId: user.id } });
      if (transactionCount !== TRANSACTION_COUNT) throw new Error(`Expected ${TRANSACTION_COUNT} transactions, got ${transactionCount}.`);
      const [{ version }] = await db.$queryRaw<Array<{ version: string }>>`SELECT version()`;
      return { transactionCount, version };
    });

    console.log(`PERF_DATA database=${config.database}`);
    console.log(`PERF_DATA users=1 transactions=${result.transactionCount} accounts=3`);
    console.log(`PERF_DATA postgres=${result.version}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(`Performance data generation failed: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
});
