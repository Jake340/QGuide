// Admin: everyone who has registered.
import { useCallback, useEffect, useState } from "react";
import { PATIENT_REFRESH_MS, formatDateTime, statusClass, getErrorMessage } from "../utils/queueHelpers.js";
import { Loading, Empty } from "../components/common.jsx";

export function PatientsPage({ request, showNotice }) {
    const [patients, setPatients] = useState([]);
    const [pagination, setPagination] = useState({ total: 0, limit: 50, offset: 0 });
    const [search, setSearch] = useState("");
    const [appliedSearch, setAppliedSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(
        async (offset = 0, { quiet = false } = {}) => {
            if (!quiet) setLoading(true);
            try {
                const params = new URLSearchParams({ limit: "50", offset: String(offset) });
                if (appliedSearch) params.set("search", appliedSearch);
                const result = await request(`/admin/patients?${params.toString()}`);
                setPatients(result.patients || []);
                setPagination(result.pagination || { total: 0, limit: 50, offset });
                setError("");
            } catch (err) {
                setError(getErrorMessage(err));
                if (!quiet) showNotice("error", getErrorMessage(err));
            } finally {
                if (!quiet) setLoading(false);
            }
        },
        [request, showNotice, appliedSearch]
    );

    useEffect(() => {
        load(0);
    }, [load]);

    // New registrations from the mobile app appear without a manual refresh.
    useEffect(() => {
        const timer = window.setInterval(() => load(pagination.offset, { quiet: true }), PATIENT_REFRESH_MS);
        return () => window.clearInterval(timer);
    }, [load, pagination.offset]);

    const canPrevious = pagination.offset > 0;
    const canNext = pagination.offset + pagination.limit < pagination.total;

    return (
        <section className="stack-lg">
            <div className="section-heading">
                <div>
                    <h2>Registered patients</h2>
                    <p className="muted">
                        Patients who registered in the Q-Guide mobile app, with their latest OPD check-in.
                        Updates every 10 seconds.
                    </p>
                </div>
                <button
                    className="button secondary"
                    onClick={() => load(pagination.offset)}
                    disabled={loading}
                >
                    ↻ Refresh
                </button>
            </div>
            <form
                className="toolbar-card"
                onSubmit={(event) => {
                    event.preventDefault();
                    setAppliedSearch(search.trim());
                }}
            >
                <label className="clinic-select-label">
                    Search name or patient code
                    <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="e.g. Dela Cruz or QG-…"
                        maxLength={100}
                    />
                </label>
                <div className="toolbar-spacer" />
                <button className="button primary" type="submit" disabled={loading}>
                    Search
                </button>
                {appliedSearch && (
                    <button
                        className="button secondary"
                        type="button"
                        onClick={() => {
                            setSearch("");
                            setAppliedSearch("");
                        }}
                    >
                        Clear
                    </button>
                )}
            </form>
            {error && <div className="alert error">{error}</div>}
            <section className="panel-card">
                <div className="panel-header">
                    <div>
                        <h3>Patient directory</h3>
                        <p className="muted">{pagination.total} registered patient(s)</p>
                    </div>
                    <div className="pagination">
                        <button
                            className="button tiny secondary"
                            disabled={!canPrevious || loading}
                            onClick={() => load(Math.max(0, pagination.offset - pagination.limit))}
                        >
                            Previous
                        </button>
                        <button
                            className="button tiny secondary"
                            disabled={!canNext || loading}
                            onClick={() => load(pagination.offset + pagination.limit)}
                        >
                            Next
                        </button>
                    </div>
                </div>
                {loading ? (
                    <Loading />
                ) : patients.length === 0 ? (
                    <Empty
                        message={
                            appliedSearch
                                ? "No patients match this search."
                                : "No patients have registered yet."
                        }
                    />
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Patient</th>
                                    <th>Date of birth</th>
                                    <th>Contact</th>
                                    <th>Registered</th>
                                    <th>Latest check-in</th>
                                    <th>Ticket</th>
                                </tr>
                            </thead>
                            <tbody>
                                {patients.map((patient) => (
                                    <tr key={patient.id}>
                                        <td>
                                            <strong>{patient.fullName}</strong>
                                            <small>{patient.patientCode}</small>
                                        </td>
                                        <td>{patient.dateOfBirth || "—"}</td>
                                        <td>{patient.contactNumber || "—"}</td>
                                        <td>{formatDateTime(patient.registeredAt)}</td>
                                        <td>
                                            {patient.lastVisit ? (
                                                <>
                                                    {patient.lastVisit.clinicName}
                                                    <small>
                                                        {formatDateTime(patient.lastVisit.checkedInAt)} ·{" "}
                                                        {patient.visitCount} visit(s)
                                                    </small>
                                                </>
                                            ) : (
                                                <span className="muted">Not checked in</span>
                                            )}
                                        </td>
                                        <td>
                                            {patient.lastVisit?.tokenNumber ? (
                                                <>
                                                    <span className="ticket-number">
                                                        {patient.lastVisit.tokenNumber}
                                                    </span>
                                                    <small>
                                                        <span
                                                            className={statusClass(patient.lastVisit.status)}
                                                        >
                                                            {patient.lastVisit.status?.replaceAll("_", " ")}
                                                        </span>
                                                    </small>
                                                </>
                                            ) : (
                                                "—"
                                            )}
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
