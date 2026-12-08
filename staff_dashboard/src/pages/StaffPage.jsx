// Admin: staff accounts and each room's assigned nurse.
import { useCallback, useEffect, useState } from "react";
import { formatDateTime, getErrorMessage } from "../utils/queueHelpers.js";
import { Loading, Empty } from "../components/common.jsx";

export function StaffPage({ request, showNotice, currentUser }) {
    const [staff, setStaff] = useState([]);
    const [rooms, setRooms] = useState([]);
    const [form, setForm] = useState({ fullName: "", username: "", email: "", password: "", role: "STAFF" });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [assigningRoom, setAssigningRoom] = useState("");
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const [staffResult, roomResult] = await Promise.all([
                request("/admin/staff"),
                request("/admin/rooms")
            ]);
            setStaff(staffResult.staff || []);
            setRooms(roomResult.rooms || []);
            setError("");
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [request]);
    useEffect(() => {
        load();
    }, [load]);

    async function assignNurse(room, assignedUserId) {
        setAssigningRoom(room.id);
        try {
            await request(`/admin/rooms/${room.id}`, {
                method: "PATCH",
                body: { assignedUserId: assignedUserId || null }
            });
            showNotice("success", `Room ${room.roomNumber} assignment saved.`);
        } catch (err) {
            showNotice("error", getErrorMessage(err));
        } finally {
            setAssigningRoom("");
            await load();
        }
    }

    const nurses = staff.filter((person) => person.role === "STAFF" && person.isActive);
    const roomsFor = (person) =>
        rooms
            .filter((room) => room.assignedUserId === person.id)
            .map((room) => `Room ${room.roomNumber}`)
            .join(", ");

    async function create(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
            await request("/admin/staff", { method: "POST", body: form });
            setForm({ fullName: "", username: "", email: "", password: "", role: "STAFF" });
            showNotice("success", "Staff account created with a hashed password.");
            await load();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    }

    async function toggleActive(person) {
        try {
            await request(`/admin/staff/${person.id}`, {
                method: "PATCH",
                body: { isActive: !person.isActive }
            });
            showNotice("success", `${person.username} ${person.isActive ? "deactivated" : "activated"}.`);
            await load();
        } catch (err) {
            showNotice("error", getErrorMessage(err));
        }
    }

    async function changeRole(person, role) {
        if (person.id === String(currentUser.id) && role !== "ADMIN") {
            showNotice("error", "You cannot remove your own administrator role.");
            await load();
            return;
        }
        try {
            await request(`/admin/staff/${person.id}`, { method: "PATCH", body: { role } });
            showNotice("success", `${person.username}'s role updated.`);
            await load();
        } catch (err) {
            showNotice("error", getErrorMessage(err));
        }
    }

    return (
        <section className="stack-lg">
            <div className="section-heading">
                <div>
                    <h2>Staff management</h2>
                    <p className="muted">Create accounts and control access for staff and administrators.</p>
                </div>
                <button className="button secondary" onClick={load} disabled={loading}>
                    ↻ Refresh
                </button>
            </div>
            <section className="panel-card form-panel">
                <div className="panel-header">
                    <div>
                        <h3>Create staff account</h3>
                        <p className="muted">Passwords are hashed by the backend before being stored.</p>
                    </div>
                </div>
                <form className="form-grid" onSubmit={create}>
                    <label>
                        Full name
                        <input
                            value={form.fullName}
                            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                            required
                            maxLength={150}
                        />
                    </label>
                    <label>
                        Username
                        <input
                            value={form.username}
                            onChange={(e) => setForm({ ...form, username: e.target.value })}
                            required
                            minLength={3}
                            maxLength={80}
                        />
                    </label>
                    <label>
                        Email (optional)
                        <input
                            type="email"
                            value={form.email}
                            onChange={(e) => setForm({ ...form, email: e.target.value })}
                            maxLength={190}
                        />
                    </label>
                    <label>
                        Role
                        <select
                            value={form.role}
                            onChange={(e) => setForm({ ...form, role: e.target.value })}
                        >
                            <option value="STAFF">STAFF</option>
                            <option value="ADMIN">ADMIN</option>
                        </select>
                    </label>
                    <label className="span-2">
                        Temporary password
                        <input
                            type="password"
                            value={form.password}
                            onChange={(e) => setForm({ ...form, password: e.target.value })}
                            required
                            minLength={12}
                            autoComplete="new-password"
                        />
                        <small>
                            Use at least 12 characters. Arrange a secure password change process before
                            production use.
                        </small>
                    </label>
                    <div className="form-actions span-2">
                        <button className="button primary" type="submit" disabled={saving}>
                            {saving ? "Creating…" : "Create account"}
                        </button>
                    </div>
                </form>
                {error && <div className="alert error">{error}</div>}
            </section>
            <section className="panel-card">
                <div className="panel-header">
                    <div>
                        <h3>Room assignments</h3>
                        <p className="muted">
                            Each room has one nurse, and each nurse handles one room. To move a nurse,
                            unassign them from their current room first.{" "}
                            {nurses.length === 0 && "Create a STAFF account above to assign a nurse."}
                        </p>
                    </div>
                </div>
                {loading ? (
                    <Loading />
                ) : rooms.length === 0 ? (
                    <Empty message="No active rooms. Add a floor and room number in Clinic management." />
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Clinic</th>
                                    <th>Room</th>
                                    <th>Assigned nurse</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rooms.map((room) => (
                                    <tr key={room.id}>
                                        <td>
                                            <strong>{room.clinicName}</strong>
                                            <small>{room.clinicCode}</small>
                                        </td>
                                        <td>
                                            {room.floorLabel} · Room {room.roomNumber}
                                        </td>
                                        <td>
                                            <select
                                                aria-label={`Assigned nurse for room ${room.roomNumber}`}
                                                value={room.assignedUserId || ""}
                                                disabled={assigningRoom === room.id}
                                                onChange={(e) => assignNurse(room, e.target.value)}
                                            >
                                                <option value="">Unassigned</option>
                                                {nurses
                                                    .filter(
                                                        (person) =>
                                                            person.id === room.assignedUserId ||
                                                            !rooms.some(
                                                                (other) => other.assignedUserId === person.id
                                                            )
                                                    )
                                                    .map((person) => (
                                                        <option key={person.id} value={person.id}>
                                                            {person.fullName}
                                                        </option>
                                                    ))}
                                            </select>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
            <section className="panel-card">
                <div className="panel-header">
                    <div>
                        <h3>Staff accounts</h3>
                        <p className="muted">{staff.length} account(s)</p>
                    </div>
                </div>
                {loading ? (
                    <Loading />
                ) : staff.length === 0 ? (
                    <Empty message="No staff accounts found." />
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Name</th>
                                    <th>Username / email</th>
                                    <th>Role</th>
                                    <th>Assigned room</th>
                                    <th>Last login</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {staff.map((person) => (
                                    <tr key={person.id}>
                                        <td>
                                            <strong>{person.fullName}</strong>
                                            <small>ID {person.id}</small>
                                        </td>
                                        <td>
                                            {person.username}
                                            <small>{person.email || "No email"}</small>
                                        </td>
                                        <td>
                                            <select
                                                className="inline-select"
                                                aria-label={`Role for ${person.username}`}
                                                value={person.role}
                                                onChange={(e) => changeRole(person, e.target.value)}
                                                disabled={person.id === String(currentUser.id)}
                                            >
                                                <option value="STAFF">STAFF</option>
                                                <option value="ADMIN">ADMIN</option>
                                            </select>
                                        </td>
                                        <td>{roomsFor(person) || <span className="muted">—</span>}</td>
                                        <td>{formatDateTime(person.lastLoginAt)}</td>
                                        <td>
                                            <span
                                                className={
                                                    person.isActive
                                                        ? "status status-completed"
                                                        : "status status-cancelled"
                                                }
                                            >
                                                {person.isActive ? "ACTIVE" : "INACTIVE"}
                                            </span>
                                        </td>
                                        <td>
                                            <button
                                                className="button tiny secondary"
                                                disabled={person.id === String(currentUser.id)}
                                                onClick={() => toggleActive(person)}
                                            >
                                                {person.isActive ? "Deactivate" : "Activate"}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </section>
    );
}
