// Admin: the record of actions taken in the system.
import { useCallback, useEffect, useState } from "react";
import { formatDateTime, getErrorMessage } from "../utils/queueHelpers.js";
import { Loading, Empty } from "../components/common.jsx";

export function AuditPage({ request, showNotice }) {
    const [logs, setLogs] = useState([]);
    const [pagination, setPagination] = useState({ total: 0, limit: 50, offset: 0 });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const load = useCallback(
        async (offset = 0) => {
            setLoading(true);
            try {
                const params = new URLSearchParams({ limit: "50", offset: String(offset) });
                const result = await request(`/admin/audit-logs?${params.toString()}`);
                setLogs(result.auditLogs || []);
                setPagination(result.pagination || { total: 0, limit: 50, offset });
                setError("");
            } catch (err) {
                setError(getErrorMessage(err));
                showNotice("error", getErrorMessage(err));
            } finally {
                setLoading(false);
            }
        },
        [request, showNotice]
    );

    useEffect(() => {
        load(0);
    }, [load]);
    const canPrevious = pagination.offset > 0;
    const canNext = pagination.offset + pagination.limit < pagination.total;

    return (
        <section className="stack-lg">
            <div className="section-heading">
                <div>
                    <h2>Audit logs</h2>
                    <p className="muted">Review administrative and queue actions for accountability.</p>
                </div>
                <button
                    className="button secondary"
                    onClick={() => load(pagination.offset)}
                    disabled={loading}
                >
                    ↻ Refresh
                </button>
            </div>
            {error && <div className="alert error">{error}</div>}
            <section className="panel-card">
                <div className="panel-header">
                    <div>
                        <h3>Recent activity</h3>
                        <p className="muted">{pagination.total} total record(s)</p>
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
                ) : logs.length === 0 ? (
                    <Empty message="No audit events have been recorded yet." />
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Time</th>
                                    <th>Actor</th>
                                    <th>Action</th>
                                    <th>Entity</th>
                                    <th>Details</th>
                                    <th>IP address</th>
                                </tr>
                            </thead>
                            <tbody>
                                {logs.map((log) => (
                                    <tr key={log.id}>
                                        <td>
                                            {formatDateTime(log.createdAt)}
                                            <small>Event #{log.id}</small>
                                        </td>
                                        <td>
                                            {log.actorName}
                                            <small>
                                                {log.actorUserId
                                                    ? `User ${log.actorUserId}`
                                                    : "System / no actor"}
                                            </small>
                                        </td>
                                        <td>
                                            <span className="audit-action">{log.action}</span>
                                        </td>
                                        <td>
                                            {log.entityType}
                                            <small>{log.entityId ? `ID ${log.entityId}` : "—"}</small>
                                        </td>
                                        <td>
                                            <details className="details-pop">
                                                <summary>View details</summary>
                                                <pre>{JSON.stringify(log.details || {}, null, 2)}</pre>
                                            </details>
                                        </td>
                                        <td>{log.ipAddress || "—"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
            <p className="muted small-note">
                Audit details are administrative metadata. Do not record passwords, access tokens, diagnoses,
                or unnecessary personal information in audit events.
            </p>
        </section>
    );
}
