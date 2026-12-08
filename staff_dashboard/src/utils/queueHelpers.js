// Small helpers shared by the dashboard pages.

export const STATUS_OPTIONS = ["WAITING", "CALLED", "IN_SERVICE", "COMPLETED", "CANCELLED", "NO_SHOW"];

export const PATIENT_REFRESH_MS = 10000;

export function formatDateTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

export function statusClass(status) {
    return `status status-${String(status || "unknown")
        .toLowerCase()
        .replaceAll("_", "-")}`;
}

export function getErrorMessage(error) {
    if (error?.status === 401) return "Your session may have expired. Please sign in again.";
    if (error?.status === 403) return "Your account does not have permission to perform this action.";
    return error?.message || "Something went wrong. Please try again.";
}

export function manilaToday() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

export function matchesSearch(ticket, search) {
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const text = `${ticket.patient?.fullName || ""} ${ticket.tokenNumber || ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
}
