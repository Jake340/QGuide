// Registers patients who cannot check in by phone.
import { useEffect, useState } from "react";
import { getErrorMessage } from "../utils/queueHelpers.js";

const EMPTY_WALK_IN = { fullName: "", dateOfBirth: "", contactNumber: "" };

export function WalkInPage({ request, isAdmin }) {
    const [form, setForm] = useState(EMPTY_WALK_IN);
    const [today] = useState(() => new Date().toISOString().slice(0, 10));
    const [clinics, setClinics] = useState([]);
    const [clinicCode, setClinicCode] = useState("");
    const [room, setRoom] = useState(null);
    const [noRoom, setNoRoom] = useState(false);
    const [duplicate, setDuplicate] = useState(null);
    const [ticket, setTicket] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;
        async function loadTarget() {
            try {
                if (isAdmin) {
                    const result = await request("/clinics");
                    if (cancelled) return;
                    const list = result.clinics || [];
                    setClinics(list);
                    setClinicCode(list[0]?.clinicCode || "");
                } else {
                    const result = await request("/queues");
                    if (!cancelled) setRoom(result.assignedRoom);
                }
            } catch (err) {
                if (cancelled) return;
                if (err?.payload?.code === "NO_ROOM_ASSIGNED") setNoRoom(true);
                else setError(getErrorMessage(err));
            }
        }
        loadTarget();
        return () => {
            cancelled = true;
        };
    }, [request, isAdmin]);

    function update(key, value) {
        setForm((old) => ({ ...old, [key]: value }));
        setDuplicate(null);
    }

    function showTicket(tokenNumber, clinicName, patientCode, note) {
        setTicket({ tokenNumber, clinicName, patientCode, note });
        setDuplicate(null);
    }

    async function register(useExistingPatient) {
        setSaving(true);
        setError("");
        try {
            const result = await request("/queues/walk-in", {
                method: "POST",
                body: { ...form, ...(isAdmin ? { clinicCode } : {}), useExistingPatient }
            });
            showTicket(
                result.ticket.tokenNumber,
                result.clinic.clinicName,
                result.patient.patientCode,
                "Added to today's queue."
            );
        } catch (err) {
            const code = err?.payload?.code;
            if (code === "POSSIBLE_DUPLICATE_PATIENT") setDuplicate(err.payload.existing);
            else if (code === "ACTIVE_QUEUE_EXISTS")
                showTicket(
                    err.payload.ticket.tokenNumber,
                    err.payload.ticket.clinicName,
                    err.payload.patientCode,
                    "This patient is already in today's queue, so no new number was created."
                );
            else setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    }

    function startOver() {
        setForm(EMPTY_WALK_IN);
        setTicket(null);
        setDuplicate(null);
        setError("");
    }

    if (noRoom) {
        return (
            <section className="panel-card">
                <div className="empty-state">
                    <div className="empty-icon">+</div>
                    <h3>No room assigned yet</h3>
                    <p>
                        Ask an administrator to assign you to a room in Staff management before registering
                        walk-in patients.
                    </p>
                </div>
            </section>
        );
    }

    if (ticket) {
        return (
            <section className="stack-lg">
                <div className="section-heading">
                    <div>
                        <h2>Walk-in registered</h2>
                        <p className="muted">{ticket.note}</p>
                    </div>
                </div>
                <section className="panel-card walkin-ticket">
                    <span>Queue number for the patient</span>
                    <strong>{ticket.tokenNumber}</strong>
                    <p>{ticket.clinicName}</p>
                    <p className="muted">
                        Patient code: <b>{ticket.patientCode}</b>
                    </p>
                    <p className="muted small-note">
                        Tell the patient their number, and write it down if they have no phone. Keep the
                        patient code private.
                    </p>
                    <button className="button primary" onClick={startOver}>
                        Register another patient
                    </button>
                </section>
            </section>
        );
    }

    return (
        <section className="stack-lg">
            <div className="section-heading">
                <div>
                    <h2>Walk-in registration</h2>
                    <p className="muted">
                        For patients who cannot connect to the Wi-Fi or do not have a phone.
                    </p>
                </div>
            </div>
            <section className="panel-card form-panel">
                <div className="panel-header">
                    <div>
                        <h3>Patient details</h3>
                        <p className="muted">
                            {isAdmin
                                ? "Choose the clinic the patient is visiting."
                                : room
                                  ? `${room.clinicName} · ${room.floorLabel} · Room ${room.roomNumber}`
                                  : "Loading your room…"}
                        </p>
                    </div>
                </div>
                <form
                    className="form-grid"
                    onSubmit={(event) => {
                        event.preventDefault();
                        register(false);
                    }}
                >
                    {isAdmin && (
                        <label className="span-2">
                            Clinic
                            <select
                                value={clinicCode}
                                onChange={(e) => {
                                    setClinicCode(e.target.value);
                                    setDuplicate(null);
                                }}
                                required
                            >
                                {clinics.map((clinic) => (
                                    <option key={clinic.id} value={clinic.clinicCode}>
                                        {clinic.clinicName}
                                    </option>
                                ))}
                            </select>
                        </label>
                    )}
                    <label className="span-2">
                        Full name
                        <input
                            value={form.fullName}
                            onChange={(e) => update("fullName", e.target.value)}
                            required
                            minLength={2}
                            maxLength={150}
                        />
                    </label>
                    <label>
                        Date of birth
                        <input
                            type="date"
                            value={form.dateOfBirth}
                            max={today}
                            onChange={(e) => update("dateOfBirth", e.target.value)}
                            required
                        />
                    </label>
                    <label>
                        Contact number (optional)
                        <input
                            type="tel"
                            value={form.contactNumber}
                            onChange={(e) => update("contactNumber", e.target.value)}
                            maxLength={30}
                        />
                    </label>
                    {!duplicate && (
                        <div className="form-actions span-2">
                            <button
                                className="button primary"
                                type="submit"
                                disabled={saving || (isAdmin ? !clinicCode : !room)}
                            >
                                {saving ? "Registering…" : "Register and get queue number"}
                            </button>
                        </div>
                    )}
                </form>
                {duplicate && (
                    <div className="walkin-duplicate">
                        <div className="alert error" role="alert">
                            <strong>{duplicate.fullName}</strong> with this date of birth is already
                            registered
                            {duplicate.contactNumber ? ` (contact: ${duplicate.contactNumber})` : ""}. Is this
                            the same person?
                        </div>
                        <div className="form-actions">
                            <button
                                className="button primary"
                                disabled={saving}
                                onClick={() => register(true)}
                            >
                                Yes, use this record
                            </button>
                            <button
                                className="button secondary"
                                disabled={saving}
                                onClick={() => setDuplicate(null)}
                            >
                                No, go back
                            </button>
                        </div>
                        <p className="muted small-note">
                            If it is a different person with the same name and birthday, ask an administrator
                            for help.
                        </p>
                    </div>
                )}
                {error && (
                    <div className="alert error" role="alert">
                        {error}
                    </div>
                )}
            </section>
        </section>
    );
}
