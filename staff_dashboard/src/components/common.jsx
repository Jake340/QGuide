// Small building blocks used on several pages.
import { Icon } from "./Icon.jsx";

export function StatCard({ label, value, tone, icon }) {
    return (
        <div className={`stat-card tone-${tone}`}>
            {icon && (
                <span className="stat-icon">
                    <Icon name={icon} size={20} />
                </span>
            )}
            <span className="stat-label">{label}</span>
            <strong>{value}</strong>
        </div>
    );
}

export function PatientSearch({ value, onChange }) {
    return (
        <label className="clinic-select-label">
            Search patient
            <input
                type="search"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder="Name or queue number"
                maxLength={100}
            />
        </label>
    );
}

export function ConfirmDialog({ title, message, onCancel, onConfirm, confirmLabel }) {
    return (
        <div className="dialog-backdrop" role="presentation">
            <section className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
                <h2 id="confirm-title">{title}</h2>
                <p>{message}</p>
                <div className="dialog-actions">
                    <button className="button secondary" onClick={onCancel}>
                        Cancel
                    </button>
                    <button className="button primary" onClick={onConfirm}>
                        {confirmLabel}
                    </button>
                </div>
            </section>
        </div>
    );
}

export function Loading() {
    return (
        <div className="empty-state">
            <div className="spinner" />
            <p className="muted">Loading data…</p>
        </div>
    );
}

export function Empty({ message }) {
    return (
        <div className="empty-state">
            <div className="empty-icon">—</div>
            <p>{message}</p>
        </div>
    );
}
