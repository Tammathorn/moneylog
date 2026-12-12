import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import { setPasswordChangedHandler, type Role } from "./api";
import { NotAllowed, Shell } from "./components/Shell";
import { Status } from "./components/Money";
import { Login } from "./pages/Login";
import { Overview } from "./pages/Overview";
import { Accounts } from "./pages/Accounts";
import { Loans } from "./pages/Loans";
import { Reports } from "./pages/Reports";
import { ChangePassword } from "./pages/ChangePassword";
import { NewTransaction } from "./pages/NewTransaction";
import { History, TransactionDetail } from "./pages/History";
import { AdminUsers } from "./pages/AdminUsers";

// Route guards are convenience only; the API enforces every permission (system SDS section 5).
function For({ role, children }: { role: Role; children: JSX.Element }) {
  const { user } = useAuth();
  return user?.role === role ? children : <NotAllowed />;
}

const CHANGE_PASSWORD = "/account/password";

export function App() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  // F-16 FR-21 (AC-81): a temporary password must be changed before any other page opens.
  // The server enforces it (403 PASSWORD_CHANGE_REQUIRED); this only sends the user to the right page.
  const [changedFor, setChangedFor] = useState<number | null>(null);
  useEffect(() => setPasswordChangedHandler(() => setChangedFor(user?.id ?? null)), [user?.id]);
  const mustChange = !!user?.mustChangePassword && changedFor !== user.id;
  if (loading) return <Status>Loading…</Status>;
  if (mustChange && pathname !== CHANGE_PASSWORD) return <Navigate to={CHANGE_PASSWORD} replace />;
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to={user.role === "ADMIN" ? "/admin/users" : "/"} replace /> : <Login />} />
      <Route element={user ? <Shell /> : <Navigate to="/login" replace />}>
        <Route path="/" element={user?.role === "ADMIN" ? <Navigate to="/admin/users" replace /> : <For role="USER"><Overview /></For>} />
        <Route path="/accounts" element={<For role="USER"><Accounts /></For>} />
        <Route path="/transactions" element={<For role="USER"><History /></For>} />
        <Route path="/transactions/new" element={<For role="USER"><NewTransaction /></For>} />
        <Route path="/transactions/:id" element={<For role="USER"><TransactionDetail /></For>} />
        <Route path="/transactions/:id/edit" element={<For role="USER"><NewTransaction /></For>} />
        <Route path="/loans" element={<For role="USER"><Loans /></For>} />
        <Route path="/reports" element={<For role="USER"><Reports /></For>} />
        <Route path={CHANGE_PASSWORD} element={user ? (
          <>
            {mustChange && <p className="notice narrow" role="alert">You must change your temporary password before you continue.</p>}
            <ChangePassword />
          </>
        ) : <Navigate to="/login" replace />} />
        <Route path="/admin/users" element={<For role="ADMIN"><AdminUsers /></For>} />
        <Route path="*" element={<p>Page not found.</p>} />
      </Route>
    </Routes>
  );
}
