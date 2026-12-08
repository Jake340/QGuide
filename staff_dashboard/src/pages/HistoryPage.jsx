// Past tickets, filtered by date, name, and status.
import { useCallback, useEffect, useState } from "react";
import {
    STATUS_OPTIONS,
    formatDateTime,
    statusClass,
    getErrorMessage,
    manilaToday,
    matchesSearch
} from "../utils/queueHelpers.js";
import { PatientSearch, Empty } from "../components/common.jsx";

export function HistoryPage({ request, isAdmin }) {
    const [today] = useState(manilaToday);
    const [date, setDate] = useState(today);
    const [clinics, setClinics] = useState([]);
    const [clinicCode, setClinicCode] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [search, setSearch] = useState("");
    const [history, setHistory] = useState(null);
    const [noRoom, setNoRoom] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!isAdmin) return undefined;
        let cancelled = false;
        request("/clinics")
            .then((result) => {
                if (cancelled) return;
                const list = result.clinics || [];
                setClinics(list);
                setClinicCode(list[0]?.clinicCode || "");
            })
            .catch((err) => {
                if (!cancelled) setError(getErrorMessage(err));
            });
        return () => {
            cancelled = true;
        };
    }, [request, isAdmin]);

    const load = useCallback(async () => {
        if (!date || (isAdmin && !clinicCode)) return;
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams({ date });
            if (isAdmin) params.set("clinicCode", clinicCode);
            setHistory(await request(`/queues?${params.toString()}`));
            setNoRoom(false);
        } catch (err) {
            setHistory(null);
            if (err?.payload?.code === "NO_ROOM_ASSIGNED") setNoRoom(true);
            else setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [request, isAdmin, clinicCode, date]);

    useEffect(() => {
        load();
    }, [load]);

    if (noRoom) {
        return (
            <section className="panel-card">
                <div className="empty-state">
                    <div className="empty-icon">◴</div>
                    <h3>No room assigned yet</h3>
                    <p>
                        Ask an administrator to assign you to a room in Staff management to see your clinic's
                        history.
                    </p>
                </div>
            </section>
        );
    }

    const all = history?.tickets || [];
    const tickets = all.filter(
        (ticket) =>
            (statusFilter === "ALL" || ticket.status === statusFilter) && matchesSearch(ticket, search)
    );
    const room = history?.assignedRoom;

    return (
        <section className="stack-lg">
            <div className="section-heading">
                <div>
                    <h2>Patient history</h2>
                    <p className="muted">
                        {room
                            ? `${room.clinicName} · ${room.floorLabel} · Room ${room.roomNumber}`
                            : "Tickets for the selected clinic and date."}
                    </p>
                </div>
                <button className="button secondary" onClick={load} disabled={loading}>
                    ↻ Refresh
                </button>
            </div>
            <div className="toolbar-card">
                {isAdmin && (
                    <label className="clinic-select-label">
                        Clinic
                        <select
                            value={clinicCode}
                            onChange={(event) => setClinicCode(event.target.value)}
                            disabled={!clinics.length}
                        >
                            {clinics.map((clinic) => (
                                <option key={clinic.id} value={clinic.clinicCode}>
                                    {clinic.clinicName}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <label className="clinic-select-label">
                    Date
                    <input
                        type="date"
                        value={date}
                        max={today}
                        onChange={(event) => setDate(event.target.value)}
                    />
                </label>
                <PatientSearch value={search} onChange={setSearch} />
                <label className="clinic-select-label">
                    Filter status
                    <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                        <option value="ALL">All statuses</option>
                        {STATUS_OPTIONS.map((status) => (
                            <option key={status} value={status}>
                                {status.replaceAll("_", " ")}
                            </option>
                        ))}
                    </select>
                </label>
                <div className="toolbar-spacer" />
                {date !== today && (
                    <button className="button secondary" onClick={() => setDate(today)}>
                        Today
                    </button>
                )}
            </div>
            {error && (
                <div className="alert error" role="alert">
                    {error}
                </div>
            )}
            <section className="panel-card">
                <div className="panel-header">
                    <div>
                        <h3>{history?.clinic?.clinicName || "History"}</h3>
                        <p className="muted">
                            {date || "Choose a date"} · {tickets.length} ticket(s)
                        </p>
                    </div>
                    {loading && (
                        <span className="inline-loading">
                            <span className="spinner small" /> Loading
                        </span>
                    )}
                </div>
                {!loading && tickets.length === 0 ? (
                    <Empty message={date ? "No patients match this date and filter." : "Choose a date."} />
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Ticket</th>
                                    <th>Patient</th>
                                    <th>Checked in</th>
                                    <th>Called</th>
                                    <th>Completed</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {tickets.map((ticket) => (
                                    <tr key={ticket.ticketId}>
                                        <td>
                                            <span className="ticket-number">{ticket.tokenNumber}</span>
                                        </td>
                                        <td>
                                            <strong>{ticket.patient?.fullName || "Patient"}</strong>
                                            <small>{ticket.patient?.patientCode || "—"}</small>
                                        </td>
                                        <td>
                                            {formatDateTime(ticket.checkedInAt)}
                                            {ticket.arrivalMethod === "STAFF" && <small>Walk-in</small>}
                                        </td>
                                        <td>{formatDateTime(ticket.timestamps?.calledAt)}</td>
                                        <td>{formatDateTime(ticket.timestamps?.completedAt)}</td>
                                        <td>
                                            <span className={statusClass(ticket.status)}>
                                                {ticket.status?.replaceAll("_", " ")}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
            <p className="muted small-note">
                Patient details are personal information. View them only for authorized OPD work.
            </p>
        </section>
    );
}
