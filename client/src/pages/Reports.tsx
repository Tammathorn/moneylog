import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError, GENERIC, type MonthlyReport } from "../api";
import { ErrorAlert, Money, Status } from "../components/Money";
import { todayBangkok } from "../money";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const FIRST_YEAR = 2000;

// F-15 AC-85: History with that month's from/to. Calendar arithmetic in UTC, so no time-zone shift.
function historyLink(month: string) {
  const [year, m] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, m, 0)).getUTCDate();
  return `/transactions?from=${month}-01&to=${month}-${lastDay}`;
}

export function Reports() {
  const thisYear = Number(todayBangkok().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true; // a slower answer for a previously chosen year is ignored
    setReport(null);
    setError(null);
    api<MonthlyReport>(`/reports/monthly?year=${year}`).then(
      (r) => { if (current) setReport(r); },
      (e) => { if (current) setError(e instanceof ApiError ? Object.values(e.fields)[0] ?? e.message : GENERIC); },
    );
    return () => { current = false; };
  }, [year]);

  const max = Math.max(1, ...(report?.months.map((m) => m.expenseSatang) ?? []));
  return (
    <section>
      <div className="page-head"><h1>Reports</h1></div>
      <div className="range">
        <label>Year{" "}
          <select aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
      </div>
      <ErrorAlert message={error} />
      {!report && !error && <Status>Loading…</Status>}
      {report && (
        <div className="card">
          <div className="table-scroll">
            <table aria-label="Monthly report">
              <thead><tr><th>Month</th><th className="num">Income</th><th className="num">Expenses</th><th className="num">Net</th><th>Expense chart</th><th>Top categories</th></tr></thead>
              <tbody>
                {report.months.map((m, i) => (
                  <tr key={m.month}>
                    <td><Link to={historyLink(m.month)}>{`${MONTHS[i]} ${report.year}`}</Link></td>
                    <td className="num"><Money satang={m.incomeSatang} /></td>
                    <td className="num"><Money satang={m.expenseSatang} /></td>
                    <td className="num"><Money satang={m.netSatang} flagNegative /></td>
                    <td className="bar-cell">{m.expenseSatang > 0 && <span className="bar" aria-hidden="true" style={{ width: `${(m.expenseSatang / max) * 100}%` }} />}</td>
                    <td>
                      {m.topCategories.length === 0 ? <span className="muted">—</span>
                        : m.topCategories.map((c) => <div key={c.id}>{c.name} <Money satang={c.amountSatang} /></div>)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th>{`Total ${report.year}`}</th>
                  <td className="num"><Money satang={report.total.incomeSatang} /></td>
                  <td className="num"><Money satang={report.total.expenseSatang} /></td>
                  <td className="num"><Money satang={report.total.netSatang} flagNegative /></td>
                  <td /><td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
