"use strict";

const byId = (id) => document.getElementById(id);

const form = byId("checkin-form");
const clinicSelect = byId("clinic");
const submitButton = byId("submit");
const nameInput = byId("full-name");
const codeInput = byId("patient-code");
const dobInput = byId("date-of-birth");
const contactInput = byId("contact-number");

let mode = "new";
const STORAGE_KEY = "qguide_active_tickets";
const LEGACY_STORAGE_KEY = "qguide_active_ticket";
const STATUS_REFRESH_MS = 15000;
const FINISHED_STATUSES = ["COMPLETED", "CANCELLED"];

let clinics = [];
let patient = null;
let patientDateOfBirth = null;
let currentTicket = null;
let refreshTimer = null;

function todayInManila() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
}

// Each number is kept on this phone only until its visit is finished, so it
// survives a reload, the Wi-Fi sign-in screen closing, or checking in another
// family member. Storage can be unavailable.
function readSavedTickets() {
    try {
        const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
        const list = Array.isArray(stored) ? stored : [];
        // A number saved by the older one-ticket version of this page.
        const legacy = JSON.parse(localStorage.getItem(LEGACY_STORAGE_KEY));
        return legacy && legacy.currentTicket ? [legacy, ...list] : list;
    } catch {
        return [];
    }
}

function writeSavedTickets(list) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
        // The ticket still shows for as long as this page stays open.
    }
}

function sameTicket(a, b) {
    return a.tokenNumber === b.tokenNumber && a.queueDate === b.queueDate;
}

function saveActiveTicket() {
    const others = readSavedTickets().filter((entry) => !sameTicket(entry.currentTicket, currentTicket));
    writeSavedTickets([{ patient, patientDateOfBirth, currentTicket }, ...others]);
}

function clearActiveTicket() {
    if (!currentTicket) return;
    writeSavedTickets(readSavedTickets().filter((entry) => !sameTicket(entry.currentTicket, currentTicket)));
}

// Queue numbers only last for the day they were issued.
function todaysTickets() {
    const today = todayInManila();
    return readSavedTickets().filter((entry) =>
        entry && entry.patient && entry.currentTicket && entry.currentTicket.queueDate === today);
}

function renderSavedTickets() {
    const list = todaysTickets();
    byId("saved-list").replaceChildren(...list.map((entry) => {
        const token = entry.currentTicket.tokenNumber;
        const label = document.createElement("span");
        label.className = "eyebrow";
        label.textContent = "TODAY";
        const number = document.createElement("strong");
        number.textContent = token;
        const heading = document.createElement("div");
        heading.append(label, number);

        const firstName = (entry.patient.fullName || "").trim().split(/\s+/)[0];
        const text = document.createElement("p");
        text.textContent = firstName && list.length > 1
            ? `${firstName}'s number on this phone.`
            : "You already have a number on this phone.";

        const view = document.createElement("button");
        view.type = "button";
        view.className = "view";
        view.textContent = "View";
        view.setAttribute("aria-label", `View number ${token}`);
        view.addEventListener("click", () => showSavedTicket(entry));

        const card = document.createElement("div");
        card.className = "saved";
        card.append(heading, text, view);
        return card;
    }));
    byId("saved-tickets").hidden = !list.length;
    byId("intro").hidden = list.length > 0;
}

function showSavedTicket(entry) {
    clearMessage();
    patient = entry.patient;
    patientDateOfBirth = entry.patientDateOfBirth;
    const { clinicName, directions, location } = entry.currentTicket;
    renderTicket(entry.currentTicket, clinicName, directions, location);
    window.scrollTo(0, 0);
    autoRefresh();
}

async function api(path, body) {
    let response;
    try {
        response = await fetch(`/api${path}`, {
            method: body ? "POST" : "GET",
            headers: body
                ? { Accept: "application/json", "Content-Type": "application/json" }
                : { Accept: "application/json" },
            body: body ? JSON.stringify(body) : undefined
        });
    } catch {
        throw new Error("Could not reach Q-Guide. Check that you are still connected to the hospital Wi-Fi, then try again.");
    }

    let data = {};
    try {
        data = await response.json();
    } catch {
        // A non-JSON reply is reported below using its status code.
    }

    if (!response.ok) {
        const error = new Error(data.message || `The server returned an error (${response.status}).`);
        error.code = data.code;
        error.status = response.status;
        error.data = data;
        throw error;
    }
    return data;
}

function showMessage(text, type = "error") {
    const box = byId("message");
    box.textContent = text;
    box.className = type === "success" ? "alert success" : "alert";
    box.hidden = false;
    box.scrollIntoView({ block: "nearest" });
}

function clearMessage() {
    byId("message").hidden = true;
}

function setBusy(busy, label) {
    submitButton.disabled = busy || !clinics.length;
    submitButton.textContent = label;
}

function markInvalid(input, invalid) {
    if (invalid) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
}

async function loadClinics() {
    byId("retry-clinics").hidden = true;
    clinicSelect.disabled = true;
    submitButton.disabled = true;
    clinicSelect.replaceChildren(new Option("Loading clinics…", ""));

    try {
        const data = await api("/clinics");
        clinics = Array.isArray(data.clinics) ? data.clinics : [];
        if (!clinics.length) throw new Error("No clinics are open for check-in right now. Please ask hospital staff for help.");

        clinicSelect.replaceChildren(
            new Option("Choose a clinic", ""),
            ...clinics.map((clinic) => new Option(clinic.clinicName, clinic.clinicCode))
        );
        clinicSelect.disabled = false;
        submitButton.disabled = false;
        clearMessage();
    } catch (error) {
        clinicSelect.replaceChildren(new Option("Clinics unavailable", ""));
        byId("retry-clinics").hidden = false;
        showMessage(error.message);
    }
}

function setMode(nextMode) {
    mode = nextMode;
    const returning = mode === "returning";
    byId("tab-new").classList.toggle("active", !returning);
    byId("tab-new").setAttribute("aria-pressed", String(!returning));
    byId("tab-returning").classList.toggle("active", returning);
    byId("tab-returning").setAttribute("aria-pressed", String(returning));
    byId("field-name").hidden = returning;
    byId("field-contact").hidden = returning;
    byId("field-code").hidden = !returning;
    byId("returning-note").hidden = !returning;
    byId("lost-code-note").hidden = !returning;
    byId("privacy-note").hidden = returning;
    clearMessage();
}

function validate() {
    const today = new Date().toISOString().slice(0, 10);
    const dob = dobInput.value;
    const problems = [];

    const nameBad = mode === "new" && !patient && nameInput.value.trim().length < 2;
    const codeBad = mode === "returning" && !patient && !codeInput.value.trim();
    const dobBad = !patient && (!dob || dob > today);
    const clinicBad = !clinicSelect.value;

    if (nameBad) problems.push("Enter your full name.");
    if (codeBad) problems.push("Enter your patient code.");
    if (dobBad) problems.push("Enter a valid date of birth.");
    if (clinicBad) problems.push("Choose the clinic you are visiting.");

    markInvalid(nameInput, nameBad);
    markInvalid(codeInput, codeBad);
    markInvalid(dobInput, dobBad);
    markInvalid(clinicSelect, clinicBad);
    return problems;
}

// A registration that worked is kept, so retrying a failed check-in does not
// register the same patient twice.
function lockInPatient() {
    byId("mode-tabs").hidden = true;
    byId("field-name").hidden = true;
    byId("field-code").hidden = true;
    byId("field-dob").hidden = true;
    byId("field-contact").hidden = true;
    byId("returning-note").hidden = true;
    byId("lost-code-note").hidden = true;
    const note = byId("registered-note");
    note.textContent = `${patient.fullName}, your patient code is ${patient.patientCode}. Choose a clinic to get your queue number.`;
    note.hidden = false;
}

function clinicFor(code) {
    return clinics.find((clinic) => clinic.clinicCode === code) || null;
}

function directionsFrom(clinic) {
    const location = clinic && clinic.location;
    if (!location) return "Please ask hospital staff for directions to this clinic.";
    const place = `${clinic.clinicName} is located on ${location.floorLabel}, Room ${location.roomNumber}.`;
    return location.directions ? `${place} ${location.directions}` : place;
}

function statusMessage(status, position) {
    if (status === "CALLED") return "Please go to the clinic room now.";
    if (status === "IN_SERVICE") return "You are being attended to.";
    if (status === "COMPLETED") return "Your visit is complete. Thank you!";
    if (status === "CANCELLED") return "This ticket was cancelled. Please ask hospital staff if this is a mistake.";
    if (status === "NO_SHOW") return "You were marked as not present. Please go to the clinic room and tell the staff.";
    return position ? `Your position in line: ${position}` : "";
}

function ordinal(n) {
    const tens = n % 100;
    if (tens >= 11 && tens <= 13) return `${n}th`;
    return `${n}${["th", "st", "nd", "rd"][n % 10] || "th"}`;
}

function renderTicket(ticket, clinicName, directions, location) {
    const status = ticket.status || "WAITING";
    const finished = FINISHED_STATUSES.includes(status);
    const called = status === "CALLED";
    const waiting = status === "WAITING" && ticket.position > 0;
    currentTicket = { ...ticket, status, clinicName, directions, location: location || null };

    // Called turns the card green with its own heading, so it is noticed at a glance.
    byId("ticket-card").classList.toggle("called", called);
    byId("turn-header").hidden = !called;
    byId("ticket-eyebrow").hidden = called;
    byId("ticket-number").textContent = ticket.tokenNumber;
    byId("ticket-clinic").textContent = clinicName;
    byId("ticket-status").className = `status ${status.toLowerCase()}`;
    byId("ticket-status-text").textContent = status.replaceAll("_", " ");
    byId("ticket-position").textContent = statusMessage(status, ticket.position);
    byId("ticket-position").hidden = waiting;
    byId("ticket-ahead").hidden = !waiting;
    if (waiting) {
        byId("ahead-count").textContent = ticket.position - 1;
        byId("line-place").textContent = ordinal(ticket.position);
    }
    const checkedAt = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    byId("ticket-updated").textContent = `Updates by itself · last checked ${checkedAt}`;
    byId("ticket-updated").hidden = finished;

    byId("room-tiles").hidden = !(called && location);
    if (location) {
        byId("room-floor").textContent = location.floorLabel;
        byId("room-number").textContent = location.roomNumber;
    }
    byId("directions-title").textContent = location
        ? `${location.floorLabel}, Room ${location.roomNumber}`
        : "Directions";
    byId("ticket-directions").textContent = directions;
    byId("missed-note").hidden = !called;
    byId("ticket-code").textContent = patient.patientCode;
    byId("save-note").hidden = finished;
    byId("refresh").hidden = finished;
    byId("connection-note").hidden = true;
    byId("another").textContent = finished ? "Start a new check-in" : "Check in another patient";
    byId("checkin-view").hidden = true;
    byId("ticket-view").hidden = false;

    if (finished) {
        clearActiveTicket();
        stopAutoRefresh();
    } else {
        saveActiveTicket();
        startAutoRefresh();
    }
}

async function refreshStatus() {
    const data = await api("/guidance/queue-status", {
        patientCode: patient.patientCode,
        dateOfBirth: patientDateOfBirth,
        tokenNumber: currentTicket.tokenNumber,
        queueDate: currentTicket.queueDate
    });
    renderTicket(data.ticket, data.clinic.clinicName, data.guidance, data.clinic.location);
}

function stopAutoRefresh() {
    window.clearInterval(refreshTimer);
    refreshTimer = null;
}

function startAutoRefresh() {
    if (refreshTimer) return;
    refreshTimer = window.setInterval(autoRefresh, STATUS_REFRESH_MS);
}

// The number stays on screen when the phone is out of Wi-Fi range.
async function autoRefresh() {
    try {
        await refreshStatus();
    } catch (error) {
        if (error.status === 404) {
            clearActiveTicket();
            startOver();
            showMessage("That ticket is no longer in the queue. Please check in again or ask hospital staff.");
        } else {
            byId("connection-note").hidden = false;
        }
    }
}

async function checkIn() {
    const clinicCode = clinicSelect.value;
    const clinic = clinicFor(clinicCode);
    const clinicName = clinic ? clinic.clinicName : clinicCode;

    try {
        const data = await api("/checkin", {
            patientCode: patient.patientCode,
            dateOfBirth: patientDateOfBirth,
            clinicCode,
            arrivalMethod: "MANUAL"
        });
        renderTicket(data.ticket, data.clinic.clinicName, directionsFrom(data.clinic), data.clinic.location);
        const firstName = (patient.fullName || "").trim().split(/\s+/)[0];
        showMessage(firstName ? `You're checked in, ${firstName}.` : "You're checked in.", "success");
    } catch (error) {
        if (error.code !== "ACTIVE_QUEUE_EXISTS" || !error.data.ticket) throw error;
        renderTicket(error.data.ticket, clinicName, directionsFrom(clinic), clinic && clinic.location);
        showMessage(error.message, "success");
    }

    await refreshStatus().catch(() => {});
}

async function submit(event) {
    event.preventDefault();
    clearMessage();

    const problems = validate();
    if (problems.length) {
        showMessage(problems.join(" "));
        return;
    }

    setBusy(true, "Please wait…");
    try {
        if (!patient) {
            const dateOfBirth = dobInput.value;
            const data = mode === "new"
                ? await api("/patients", {
                    fullName: nameInput.value.trim(),
                    dateOfBirth,
                    contactNumber: contactInput.value.trim() || undefined
                })
                : await api("/patients/lookup", {
                    patientCode: codeInput.value.trim().toUpperCase(),
                    dateOfBirth
                });
            patient = data.patient;
            patientDateOfBirth = dateOfBirth;
            lockInPatient();
        }
        await checkIn();
    } catch (error) {
        if (error.code === "POSSIBLE_DUPLICATE_PATIENT") {
            setMode("returning");
            showMessage("You may already be registered. Enter your patient code and date of birth, or ask hospital staff for help.");
        } else {
            showMessage(error.message);
        }
    } finally {
        setBusy(false, "Get my queue number");
    }
}

// Saved numbers stay on the phone and are offered on the form.
function startOver() {
    stopAutoRefresh();
    patient = null;
    patientDateOfBirth = null;
    currentTicket = null;
    form.reset();
    byId("registered-note").hidden = true;
    byId("mode-tabs").hidden = false;
    byId("field-dob").hidden = false;
    byId("ticket-view").hidden = true;
    byId("checkin-view").hidden = false;
    setMode("new");
    renderSavedTickets();
    window.scrollTo(0, 0);
}

form.addEventListener("submit", submit);
byId("tab-new").addEventListener("click", () => setMode("new"));
byId("tab-returning").addEventListener("click", () => setMode("returning"));
byId("retry-clinics").addEventListener("click", loadClinics);
byId("another").addEventListener("click", startOver);
byId("copy-code").addEventListener("click", async () => {
    const button = byId("copy-code");
    let copied = false;
    try {
        await navigator.clipboard.writeText(patient.patientCode);
        copied = true;
    } catch {
        // The Wi-Fi sign-in page is plain http, where the clipboard API is often
        // missing, so select the code and use the older copy command instead.
        const range = document.createRange();
        range.selectNodeContents(byId("ticket-code"));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        copied = document.execCommand("copy");
    }
    button.textContent = copied ? "Copied" : "Selected";
    window.setTimeout(() => { button.textContent = "Copy"; }, 2000);
});
byId("refresh").addEventListener("click", async () => {
    const button = byId("refresh");
    button.disabled = true;
    try {
        await refreshStatus();
        showMessage("Queue status updated.", "success");
    } catch (error) {
        showMessage(error.message);
    } finally {
        button.disabled = false;
    }
});

function restoreActiveTicket() {
    const list = todaysTickets();
    writeSavedTickets(list);
    if (list.length) showSavedTicket(list[0]);
}

dobInput.max = new Date().toISOString().slice(0, 10);
loadClinics();
restoreActiveTicket();
