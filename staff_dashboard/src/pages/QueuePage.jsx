// Live queue: call patients and update their tickets.
import { useCallback, useEffect, useState } from "react";
import {
    STATUS_OPTIONS,
    PATIENT_REFRESH_MS,
    formatDateTime,
    statusClass,
    getErrorMessage,
    matchesSearch
} from "../utils/queueHelpers.js";
import { StatCard, PatientSearch } from "../components/common.jsx";

function TicketActions({ ticket, onUpdate, busy }) {
    const actions = {
        WAITING: [
            { label: "Call", status: "CALLED", primary: true },
            { label: "No-show", status: "NO_SHOW" },
            { label: "Cancel", status: "CANCELLED" }
        ],
        CALLED: [
            { label: "Start service", status: "IN_SERVICE", primary: true },
            { label: "Return to waiting", status: "WAITING" },
            { label: "No-show", status: "NO_SHOW" }
        ],
        IN_SERVICE: [{ label: "Complete", status: "COMPLETED", primary: true }],
        NO_SHOW: [{ label: "Return to waiting", status: "WAITING", primary: true }],
        COMPLETED: [],
        CANCELLED: []
    };
    const options = actions[ticket.status] || [];
    if (!options.length) return <span className="muted">No actions</span>;
    return (
        <div className="action-group">
            {options.map((action) => (
                <button
                    key={action.status}
                    type="button"
                    className={`button tiny ${action.primary ? "primary" : "secondary"}`}
                    disabled={busy}
                    onClick={() => onUpdate(ticket, action.status)}
                >
                    {action.label}
                </button>
            ))}
        </div>
    );
}

export function QueuePage({ request, showNotice, isAdmin }) {
    const [clinics, setClinics] = useState([]);
    const [clinicCode, setClinicCode] = useState("");
    const [queue, setQueue] = useState(null);
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [search, setSearch] = useState("");
    const [loadingClinics, setLoadingClinics] = useState(isAdmin);
    const [loadingQueue, setLoadingQueue] = useState(false);
    const [workingTicket, setWorkingTicket] = useState("");
    const [noRoom, setNoRoom] = useState(false);
    const [error, setError] = useState("");

    // Staff have no clinic choice: the API returns their assigned room's queue.
    const loadClinics = useCallback(async () => {
        if (!isAdmin) return;
        setLoadingClinics(true);
        try {
            const result = await request("/clinics");
            const list = Array.isArray(result?.clinics) ? result.clinics : [];
            setClinics(list);
            setClinicCode((current) =>
                list.some((clinic) => clinic.clinicCode === current) ? current : list[0]?.clinicCode || ""
            );
            setError(
                list.length
                    ? ""
                    : "No active clinics were returned. Check the clinic seed data in phpMyAdmin."
            );
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoadingClinics(false);
        }
    }, [request, isAdmin]);

    const loadQueue = useCallback(async () => {
        if (isAdmin && !clinicCode) {
            setQueue(null);
            return;
        }
        setLoadingQueue(true);
        setError("");
        try {
            const query = isAdmin ? `?${new URLSearchParams({ clinicCode }).toString()}` : "";
            const result = await request(`/queues${query}`);
            setQueue(result);
            setNoRoom(false);
        } catch (err) {
            if (err?.payload?.code === "NO_ROOM_ASSIGNED") {
                setQueue(null);
                setNoRoom(true);
            } else {
                setError(getErrorMessage(err));
            }
        } finally {
            setLoadingQueue(false);
        }
    }, [clinicCode, request, isAdmin]);

    useEffect(() => {
        loadClinics();
    }, [loadClinics]);
    useEffect(() => {
        loadQueue();
    }, [loadQueue]);

    // Mobile app check-ins appear without a manual refresh.
    useEffect(() => {
        const timer = window.setInterval(loadQueue, PATIENT_REFRESH_MS);
        return () => window.clearInterval(timer);
    }, [loadQueue]);

    const hasClinic = isAdmin ? Boolean(clinicCode) : Boolean(queue?.clinic);

    async function callNext() {
        if (!hasClinic) return;
        setWorkingTicket("CALL_NEXT");
        try {
            const result = await request("/queues/call-next", {
                method: "POST",
                body: isAdmin ? { clinicCode } : {}
            });
            showNotice("success", `${result.ticket?.tokenNumber || "Next ticket"} has been called.`);
            await loadQueue();
        } catch (err) {
            showNotice("error", getErrorMessage(err));
        } finally {
            setWorkingTicket("");
        }
    }

    async function updateStatus(ticket, status) {
        setWorkingTicket(ticket.ticketId);
        try {
            await request(`/queues/${ticket.ticketId}/status`, {
                method: "PATCH",
                body: {
                    status,
                    reason: status === "COMPLETED" ? "Completed from staff dashboard" : undefined
                }
            });
            showNotice("success", `${ticket.tokenNumber} updated to ${status.replaceAll("_", " ")}.`);
            await loadQueue();
        } catch (err) {
            showNotice("error", getErrorMessage(err));
        } finally {
            setWorkingTicket("");
        }
    }

    const summary = queue?.summary || {
        total: 0,
        waiting: 0,
        called: 0,
        inService: 0,
        completed: 0,
        cancelled: 0,
        noShow: 0
    };
    const allTickets = queue?.tickets || [];
    const tickets = allTickets.filter(
        (ticket) =>
            (statusFilter === "ALL" || ticket.status === statusFilter) && matchesSearch(ticket, search)
    );
    const room = queue?.assignedRoom;

    if (noRoom) {
        return (
            <section className="stack-lg">
                <div className="section-heading">
                    <div>
                        <h2>Live clinic queue</h2>
                    </div>
                </div>
                <section className="panel-card">
                    <div className="empty-state">
                        <div className="empty-icon">▤</div>
                        <h3>No room assigned yet</h3>
                        <p>
                            Ask an administrator to assign you to a room in Staff management. Your queue will
                            appear here automatically.
                        </p>
                    </div>
                </section>
            </section>
        );
    }

    return (
        <section className="stack-lg">
            <div className="section-heading">
                <div>
                    <h2>Live clinic queue</h2>
                    <p className="muted">Monitor check-ins and update tickets as patients are served.</p>
                </div>
                <button
                    className="button secondary"
                    onClick={() => {
                        loadClinics();
                        loadQueue();
                    }}
                    disabled={loadingClinics || loadingQueue}
                >
                    ↻ Refresh
                </button>
            </div>

            <div className="toolbar-card">
                {isAdmin ? (
                    <label className="clinic-select-label">
                        Selected clinic
                        <select
                            value={clinicCode}
                            onChange={(event) => setClinicCode(event.target.value)}
                            disabled={loadingClinics || !clinics.length}
                        >
                            {clinics.length === 0 && <option value="">No active clinics</option>}
                            {clinics.map((clinic) => (
                                <option key={clinic.id} value={clinic.clinicCode}>
                                    {clinic.clinicName} ({clinic.clinicCode})
                                </option>
                            ))}
                        </select>
                    </label>
                ) : (
                    room && (
                        <div className="clinic-select-label">
                            Your room
                            <strong>
                                {room.clinicName} · {room.floorLabel} · Room {room.roomNumber}
                            </strong>
                        </div>
                    )
                )}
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
                <button
                    className="button primary call-next"
                    onClick={callNext}
                    disabled={!hasClinic || loadingQueue || Boolean(workingTicket)}
                >
                    {workingTicket === "CALL_NEXT" ? "Calling…" : "▶ Call next"}
                </button>
            </div>

            {error && <div className="alert error">{error}</div>}

            <div className="stat-grid">
                <StatCard label="Tickets today" value={summary.total ?? tickets.length} tone="navy" icon="ticket" />
                <StatCard label="Waiting" value={summary.waiting ?? 0} tone="amber" icon="clock" />
                <StatCard label="Called" value={summary.called ?? 0} tone="called" icon="megaphone" />
                <StatCard label="In service" value={summary.inService ?? 0} tone="teal" icon="pulse" />
                <StatCard label="Completed" value={summary.completed ?? 0} tone="completed" icon="check" />
            </div>

            <section className="panel-card">
                <div className="panel-header">
                    <div>
                        <h3>{queue?.clinic?.clinicName || "Queue tickets"}</h3>
                        <p className="muted">Queue date: {queue?.queueDate || "—"}</p>
                    </div>
                    {loadingQueue && (
                        <span className="inline-loading">
                            <span className="spinner small" /> Updating
                        </span>
                    )}
                </div>
                {tickets.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-icon">▤</div>
                        <h3>No tickets to display</h3>
                        <p>
                            {hasClinic
                                ? "No tickets match this clinic and filter for today's queue."
                                : "Select a clinic after clinic data has been added."}
                        </p>
                    </div>
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Ticket</th>
                                    <th>Patient</th>
                                    <th>Checked in</th>
                                    <th>Room</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {tickets.map((ticket) => (
                                    <tr key={ticket.ticketId}>
                                        <td>
                                            <span className="ticket-number">{ticket.tokenNumber}</span>
                                            <small>#{ticket.sequenceNumber}</small>
                                        </td>
                                        <td>
                                            <strong>{ticket.patient?.fullName || "Patient"}</strong>
                                            <small>{ticket.patient?.patientCode || "—"}</small>
                                        </td>
                                        <td>
                                            {formatDateTime(ticket.checkedInAt)}
                                            {ticket.arrivalMethod === "STAFF" && <small>Walk-in</small>}
                                        </td>
                                        <td>
                                            {ticket.clinic?.floorLabel || ticket.clinic?.roomNumber
                                                ? `${ticket.clinic?.floorLabel || ""} · Room ${ticket.clinic?.roomNumber || "—"}`
                                                : "Not configured"}
                                        </td>
                                        <td>
                                            <span className={statusClass(ticket.status)}>
                                                {ticket.status?.replaceAll("_", " ")}
                                            </span>
                                        </td>
                                        <td>
                                            <TicketActions
                                                ticket={ticket}
                                                onUpdate={updateStatus}
                                                busy={
                                                    workingTicket === ticket.ticketId ||
                                                    Boolean(workingTicket && workingTicket !== "CALL_NEXT")
                                                }
                                            />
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
