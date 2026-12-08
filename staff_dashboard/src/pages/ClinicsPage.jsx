// Admin: clinics, queue prefixes, and room details.
import { useCallback, useEffect, useState } from "react";
import { getErrorMessage } from "../utils/queueHelpers.js";
import { Loading, Empty } from "../components/common.jsx";

const EMPTY_CLINIC = {
    clinicCode: "",
    clinicName: "",
    tokenPrefix: "",
    description: "",
    isActive: true,
    floorLabel: "",
    roomNumber: "",
    directions: ""
};

export function ClinicsPage({ request, showNotice }) {
    const [clinics, setClinics] = useState([]);
    const [form, setForm] = useState(EMPTY_CLINIC);
    const [editingId, setEditingId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const result = await request("/admin/clinics");
            setClinics(result.clinics || []);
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

    function resetForm() {
        setEditingId(null);
        setForm(EMPTY_CLINIC);
    }
    function editClinic(clinic) {
        setEditingId(clinic.id);
        setForm({
            clinicCode: clinic.clinicCode || "",
            clinicName: clinic.clinicName || "",
            tokenPrefix: clinic.tokenPrefix || "",
            description: clinic.description || "",
            isActive: Boolean(clinic.isActive),
            floorLabel: clinic.location?.floorLabel || "",
            roomNumber: clinic.location?.roomNumber || "",
            directions: clinic.location?.directions || ""
        });
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    async function save(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
            const body = {
                clinicName: form.clinicName.trim(),
                tokenPrefix: form.tokenPrefix.trim().toUpperCase(),
                description: form.description.trim(),
                floorLabel: form.floorLabel.trim(),
                roomNumber: form.roomNumber.trim(),
                directions: form.directions.trim()
            };
            if (!editingId) {
                body.clinicCode = form.clinicCode.trim().toUpperCase();
                await request("/admin/clinics", { method: "POST", body });
                showNotice("success", "Clinic created.");
            } else {
                body.isActive = Boolean(form.isActive);
                await request(`/admin/clinics/${editingId}`, { method: "PATCH", body });
                showNotice("success", "Clinic updated.");
            }
            resetForm();
            await load();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    }

    async function toggleActive(clinic) {
        try {
            await request(`/admin/clinics/${clinic.id}`, {
                method: "PATCH",
                body: { isActive: !clinic.isActive }
            });
            showNotice("success", `${clinic.clinicName} ${clinic.isActive ? "deactivated" : "activated"}.`);
            await load();
        } catch (err) {
            showNotice("error", getErrorMessage(err));
        }
    }

    function update(key, value) {
        setForm((old) => ({ ...old, [key]: value }));
    }

    return (
        <section className="stack-lg">
            <div className="section-heading">
                <div>
                    <h2>Clinic management</h2>
                    <p className="muted">
                        Maintain clinic codes, queue prefixes, active state, and approved room directions.
                    </p>
                </div>
                <button className="button secondary" onClick={load} disabled={loading}>
                    ↻ Refresh
                </button>
            </div>
            <section className="panel-card form-panel">
                <div className="panel-header">
                    <div>
                        <h3>{editingId ? "Edit clinic" : "Add a clinic"}</h3>
                        <p className="muted">Room details should be confirmed by authorized EVMC staff.</p>
                    </div>
                    {editingId && (
                        <button className="button secondary" onClick={resetForm}>
                            Cancel edit
                        </button>
                    )}
                </div>
                <form className="form-grid" onSubmit={save}>
                    {!editingId && (
                        <label>
                            Clinic code
                            <input
                                value={form.clinicCode}
                                onChange={(e) => update("clinicCode", e.target.value)}
                                placeholder="e.g. FAMED"
                                required
                                maxLength={20}
                            />
                        </label>
                    )}
                    <label>
                        Clinic name
                        <input
                            value={form.clinicName}
                            onChange={(e) => update("clinicName", e.target.value)}
                            required
                            maxLength={150}
                        />
                    </label>
                    <label>
                        Queue token prefix
                        <input
                            value={form.tokenPrefix}
                            onChange={(e) => update("tokenPrefix", e.target.value)}
                            placeholder="e.g. F"
                            required
                            maxLength={8}
                        />
                    </label>
                    <label className="span-2">
                        Description
                        <input
                            value={form.description}
                            onChange={(e) => update("description", e.target.value)}
                            maxLength={500}
                        />
                    </label>
                    <label>
                        Floor label
                        <input
                            value={form.floorLabel}
                            onChange={(e) => update("floorLabel", e.target.value)}
                            placeholder="e.g. 2nd Floor"
                            maxLength={50}
                        />
                    </label>
                    <label>
                        Room number
                        <input
                            value={form.roomNumber}
                            onChange={(e) => update("roomNumber", e.target.value)}
                            maxLength={30}
                        />
                    </label>
                    <label className="span-2">
                        Directions
                        <textarea
                            value={form.directions}
                            onChange={(e) => update("directions", e.target.value)}
                            rows="2"
                            maxLength={500}
                        />
                    </label>
                    {editingId && (
                        <label className="checkbox-label">
                            <input
                                type="checkbox"
                                checked={form.isActive}
                                onChange={(e) => update("isActive", e.target.checked)}
                            />{" "}
                            Clinic is active
                        </label>
                    )}
                    <div className="form-actions span-2">
                        <button className="button primary" type="submit" disabled={saving}>
                            {saving ? "Saving…" : editingId ? "Save clinic" : "Create clinic"}
                        </button>
                        {!editingId && (
                            <button className="button secondary" type="button" onClick={resetForm}>
                                Clear
                            </button>
                        )}
                    </div>
                </form>
                {error && <div className="alert error">{error}</div>}
            </section>
            <section className="panel-card">
                <div className="panel-header">
                    <div>
                        <h3>Clinic directory</h3>
                        <p className="muted">{clinics.length} clinic record(s)</p>
                    </div>
                </div>
                {loading ? (
                    <Loading />
                ) : clinics.length === 0 ? (
                    <Empty message="No clinic records found." />
                ) : (
                    <div className="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Clinic</th>
                                    <th>Token prefix</th>
                                    <th>Location</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {clinics.map((clinic) => (
                                    <tr key={clinic.id}>
                                        <td>
                                            <strong>{clinic.clinicName}</strong>
                                            <small>{clinic.clinicCode}</small>
                                        </td>
                                        <td>
                                            <span className="prefix-pill">{clinic.tokenPrefix}</span>
                                        </td>
                                        <td>
                                            {clinic.location ? (
                                                <>
                                                    {clinic.location.floorLabel} · Room{" "}
                                                    {clinic.location.roomNumber}
                                                    <small>{clinic.location.directions || ""}</small>
                                                </>
                                            ) : (
                                                <span className="muted">Not configured</span>
                                            )}
                                        </td>
                                        <td>
                                            <span
                                                className={
                                                    clinic.isActive
                                                        ? "status status-completed"
                                                        : "status status-cancelled"
                                                }
                                            >
                                                {clinic.isActive ? "ACTIVE" : "INACTIVE"}
                                            </span>
                                        </td>
                                        <td>
                                            <div className="action-group">
                                                <button
                                                    className="button tiny secondary"
                                                    onClick={() => editClinic(clinic)}
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    className="button tiny secondary"
                                                    onClick={() => toggleActive(clinic)}
                                                >
                                                    {clinic.isActive ? "Deactivate" : "Activate"}
                                                </button>
                                            </div>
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
