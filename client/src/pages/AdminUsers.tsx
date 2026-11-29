import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, GENERIC, type AdminUser, type CreatedUser } from "../api";
import { useAuth } from "../auth";
import { ErrorAlert, Status } from "../components/Money";

// F-16 FR-21 (AC-81). New accounts always get the User role; the server checks every field.
function NewUserForm({ onCreated, onCancel }: { onCreated: (r: CreatedUser) => void; onCancel: () => void }) {
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      onCreated(await api<CreatedUser>("/admin/users", { method: "POST", body: { email, displayName, role: "USER" } }));
    } catch (err) {
      if (err instanceof ApiError) { setFields(err.fields); setError(Object.keys(err.fields).length ? null : err.message); }
      else setError(GENERIC);
      setBusy(false);
    }
  }

  return (
    <form className="card narrow" onSubmit={submit} noValidate aria-label="New user">
      <h2>New user</h2>
      <ErrorAlert message={error} />
      <label htmlFor="new-email">E-mail</label>
      <input id="new-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
      {fields.email && <p className="field-error">{fields.email}</p>}
      <label htmlFor="new-name">Display name</label>
      <input id="new-name" autoComplete="off" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
      {fields.displayName && <p className="field-error">{fields.displayName}</p>}
      {fields.role && <p className="field-error">{fields.role}</p>}
      <p className="muted small">The account gets the User role and a temporary password that must be changed at first sign-in.</p>
      <button type="submit" className="primary" disabled={busy}>{busy ? "Creating…" : "Create"}</button>{" "}
      <button type="button" onClick={onCancel} disabled={busy}>Cancel</button>
    </form>
  );
}

export function AdminUsers() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  // F-16 FR-21: the temporary password lives only in this state until Done (AC-81 "shown once").
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  useEffect(() => {
    api<{ users: AdminUser[] }>("/admin/users").then((r) => setUsers(r.users), (e) => setError(e instanceof ApiError ? e.message : GENERIC));
  }, []);

  async function toggle(u: AdminUser) {
    setBusyId(u.id);
    setError(null);
    try {
      const r = await api<{ user: AdminUser }>(`/admin/users/${u.id}`, { method: "PATCH", body: { isActive: !u.isActive } });
      setUsers((list) => list?.map((x) => (x.id === u.id ? r.user : x)) ?? null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : GENERIC);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section>
      <h1>Users</h1>
      <p className="muted">Administrators control who can sign in. Financial records are private to each user.</p>
      <ErrorAlert message={error} />
      {created && (
        <div className="card success" role="status">
          <p>New user <strong>{created.email}</strong> can sign in with this temporary password:</p>
          <p><code data-testid="temporary-password">{created.password}</code></p>
          <p>Copy this password now. It will not be shown again.</p>
          <button type="button" onClick={() => setCreated(null)}>Done</button>
        </div>
      )}
      {!created && !creating && users && <p><button type="button" className="primary" onClick={() => setCreating(true)}>New user</button></p>}
      {creating && <NewUserForm onCancel={() => setCreating(false)} onCreated={(r) => {
        setCreating(false);
        setCreated({ email: r.user.email, password: r.temporaryPassword });
        setUsers((list) => (list ? [...list, r.user] : list));
      }} />}
      {!users && !error && <Status>Loading…</Status>}
      {users && (
        <div className="card">
          <table aria-label="Users">
            <thead><tr><th>E-mail</th><th>Name</th><th>Role</th><th>Status</th><th /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>{u.email}</td>
                  <td>{u.displayName}</td>
                  <td>{u.role === "ADMIN" ? "Administrator" : "User"}</td>
                  <td><span className={`badge ${u.isActive ? "on" : "off"}`} data-testid={`status-${u.email}`}>{u.isActive ? "Enabled" : "Disabled"}</span></td>
                  <td className="actions">
                    {u.id === me?.id ? <span className="muted">You</span> : (
                      <button type="button" disabled={busyId === u.id} onClick={() => toggle(u)} aria-label={`${u.isActive ? "Disable" : "Enable"} ${u.email}`}>
                        {busyId === u.id ? "Saving…" : u.isActive ? "Disable" : "Enable"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
