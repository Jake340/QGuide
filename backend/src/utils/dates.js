// Date rules shared across the API. Queue days follow Philippine time.

function getManilaDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
}

// True for a real calendar date written as YYYY-MM-DD.
function isValidDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isValidDateOfBirth(value) {
    return isValidDate(value) && value <= new Date().toISOString().slice(0, 10);
}

module.exports = { getManilaDate, isValidDate, isValidDateOfBirth };
