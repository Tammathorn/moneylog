import { Router } from "express";
import { getPrisma } from "../prisma.js";
import { handle, sendValidation } from "../lib/http-error.js";
import { authOf, userOnly } from "../middleware/auth.js";
import { currentYear, monthlyReport, parseReportYear } from "../domain/report.js";
import { fromDbDate, toDbDate } from "../domain/dates.js";

export const reportsRouter = Router();

// F-15 - AC-82..AC-84.
reportsRouter.get("/monthly", userOnly, handle(async (req, res) => {
  const year = parseReportYear(req.query.year);
  if (year === null) return sendValidation(res, { year: `Enter a year from 2000 to ${currentYear()}.` });

  const userId = authOf(res).user.id;
  const prisma = getPrisma();
  const [accounts, txs] = await Promise.all([
    prisma.account.findMany({ where: { userId }, orderBy: { name: "asc" } }),
    prisma.moneyTransaction.findMany({
      where: { userId, date: { gte: toDbDate(`${year}-01-01`), lte: toDbDate(`${year}-12-31`) } },
      select: { kind: true, accountId: true, totalSatang: true, date: true, lines: { select: { accountId: true, amountSatang: true } } },
    }),
  ]);
  const transactions = txs.map((t) => ({ ...t, date: fromDbDate(t.date) }));
  res.json(monthlyReport(accounts, transactions, year));
}));
