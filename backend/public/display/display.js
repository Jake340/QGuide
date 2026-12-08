// "Now Serving" TV board. Polls the public board endpoint, shows each clinic's
// current and next numbers, and announces new calls (chime + voice) once staff
// turn sound on. Shows queue numbers only, never patient names.
"use strict";

const POLL_MS = 3000;
const BANNER_MS = 12000;
const SOUND_KEY = "qguide_display_sound";

const byId = (id) => document.getElementById(id);
// Each TV shows one clinic: /display/?clinic=FAMED. "all" shows every clinic;
// no parameter shows a picker so staff can choose the clinic for this screen.
const clinicParam = (new URLSearchParams(location.search).get("clinic") || "").trim();
const showAll = clinicParam.toLowerCase() === "all";
const picking = !clinicParam;
// On a one-clinic TV the big number itself flashes, so the extra banner is hidden.
document.body.classList.toggle("single-mode", !showAll && !picking);
const seenCalls = new Set();
let firstLoad = true;
let soundOn = localStorage.getItem(SOUND_KEY) === "1";
let audioContext = null;
let bannerTimer = null;
const announcements = [];
let announcing = false;

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

function roomText(room) {
    if (!room) return "Ask OPD staff for the room";
    return `${room.floorLabel ? `${room.floorLabel}, ` : ""}Room ${room.roomNumber}`;
}

// ---- Clock -----------------------------------------------------------------
function tick() {
    const now = new Date();
    byId("clock-time").textContent = now.toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
    byId("clock-date").textContent = now.toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", timeZone: "Asia/Manila" });
}

// ---- Rendering -------------------------------------------------------------
function renderClinic(clinic, freshTokens, single = false) {
    const called = clinic.nowServing.filter((t) => t.status === "CALLED");
    const inService = clinic.nowServing.filter((t) => t.status === "IN_SERVICE");
    const main = called[0] || inService[0] || null;
    const others = clinic.nowServing.filter((t) => t !== main);

    let serving;
    if (main) {
        const isFresh = freshTokens.has(main.tokenNumber);
        serving = `
            <span class="label">${main.status === "CALLED" ? "Now serving" : "In consultation"}</span>
            <div class="token-main${isFresh ? " fresh" : ""}">${escapeHtml(main.tokenNumber)}</div>
            <span class="proceed">${main.status === "CALLED" ? "Please proceed to " : ""}${escapeHtml(roomText(main.room))}</span>
            ${others.length ? `<div class="also">${others.map((t) => `<span>${escapeHtml(t.tokenNumber)}<small>${t.status === "CALLED" ? "Called" : "In consultation"}</small></span>`).join("")}</div>` : ""}`;
    } else {
        serving = `<span class="label">Now serving</span><div class="idle">—</div>`;
    }

    const next = clinic.upNext.length
        ? clinic.upNext.map((token) => `<span>${escapeHtml(token)}</span>`).join("")
        : "<em>No one waiting</em>";

    return `
        <article class="clinic${single ? " single" : ""}">
            <div class="clinic-head">
                <h2>${escapeHtml(clinic.clinicName)}</h2>
                <p>${escapeHtml(roomText(clinic.room))}</p>
            </div>
            <div class="serving">${serving}</div>
            <div class="next">
                <div class="next-head"><span class="label">Next</span><b>${clinic.waitingCount} waiting</b></div>
                <div class="chips">${next}</div>
            </div>
        </article>`;
}

function renderPicker(board) {
    const container = byId("clinics");
    container.className = "clinics picker";
    const buttons = board.clinics
        .map((clinic) => `<a class="pick" href="?clinic=${encodeURIComponent(clinic.clinicCode)}"><strong>${escapeHtml(clinic.clinicName)}</strong><span>${escapeHtml(roomText(clinic.room))}</span></a>`)
        .join("");
    container.innerHTML = `
        <div class="picker-box">
            <h2>Which clinic is this TV for?</h2>
            <p>Each clinic gets its own screen. Pick one, then bookmark the page or leave it open on the TV.</p>
            <div class="picks">${buttons || "<em>No clinics are open right now.</em>"}<a class="pick all" href="?clinic=all"><strong>All clinics</strong><span>One shared screen</span></a></div>
        </div>`;
}

function render(board, freshTokens) {
    const container = byId("clinics");
    const single = !showAll;
    container.className = `clinics${single ? " single" : ""}`;
    if (!board.clinics.length) {
        container.innerHTML = single
            ? `<p class="empty-board">Clinic "${escapeHtml(clinicParam)}" was not found or is closed. <a href="./">Choose another clinic</a></p>`
            : `<p class="empty-board">No clinics are open right now.</p>`;
        return;
    }
    container.innerHTML = board.clinics.map((clinic) => renderClinic(clinic, freshTokens, single)).join("");
}

// Keep only this TV's clinic (matched by code, case-insensitive).
function filterBoard(board) {
    if (showAll || picking) return board;
    const code = clinicParam.toUpperCase();
    return { ...board, clinics: board.clinics.filter((clinic) => String(clinic.clinicCode).toUpperCase() === code) };
}

// ---- New-call detection ----------------------------------------------------
function findNewCalls(board) {
    const calls = [];
    for (const clinic of board.clinics) {
        for (const ticket of clinic.nowServing) {
            if (ticket.status !== "CALLED") continue;
            const key = `${ticket.tokenNumber}|${ticket.calledAt}`;
            if (seenCalls.has(key)) continue;
            seenCalls.add(key);
            calls.push({ ...ticket, clinicName: clinic.clinicName });
        }
    }
    calls.sort((a, b) => new Date(a.calledAt || 0) - new Date(b.calledAt || 0));
    return calls;
}

function showBanner(call) {
    byId("call-token").textContent = call.tokenNumber;
    byId("call-where").textContent = `${call.clinicName} · ${roomText(call.room)}`;
    const banner = byId("call-banner");
    banner.hidden = true;
    void banner.offsetWidth; // restart the pulse animation
    banner.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { banner.hidden = true; }, BANNER_MS);
}

// ---- Sound -----------------------------------------------------------------
function chime() {
    if (!audioContext) return Promise.resolve();
    const start = audioContext.currentTime;
    [[880, 0], [660, 0.45]].forEach(([freq, offset]) => {
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, start + offset);
        gain.gain.exponentialRampToValueAtTime(0.4, start + offset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.9);
        osc.connect(gain).connect(audioContext.destination);
        osc.start(start + offset);
        osc.stop(start + offset + 1);
    });
    return new Promise((resolve) => setTimeout(resolve, 1300));
}

// "FAMED-014" is read as "F A M E D, number 14" so it is easy to hear.
function spokenToken(token) {
    const match = /^([A-Za-z]+)-?0*(\d+)$/.exec(token || "");
    if (!match) return token;
    return `${match[1].toUpperCase().split("").join(" ")}, number ${match[2]}`;
}

function speak(text) {
    return new Promise((resolve) => {
        if (!("speechSynthesis" in window)) return resolve();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-US";
        utterance.rate = 0.9;
        utterance.onend = resolve;
        utterance.onerror = resolve;
        window.speechSynthesis.speak(utterance);
        setTimeout(resolve, 15000);
    });
}

async function playAnnouncements() {
    if (announcing) return;
    announcing = true;
    while (announcements.length) {
        const call = announcements.shift();
        showBanner(call);
        if (soundOn) {
            await chime();
            const where = call.room ? `${call.room.floorLabel ? `${call.room.floorLabel}, ` : ""}room ${call.room.roomNumber}` : call.clinicName;
            const text = `Now serving ${spokenToken(call.tokenNumber)}. Please proceed to ${call.clinicName}, ${where}.`;
            await speak(text);
            await speak(text);
        } else {
            await new Promise((resolve) => setTimeout(resolve, 4000));
        }
    }
    announcing = false;
}

function enableAudio() {
    if (!audioContext) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioContext = new Ctx();
    }
    if (audioContext && audioContext.state === "suspended") audioContext.resume();
}

function updateSoundButton() {
    const button = byId("sound");
    button.textContent = soundOn ? "Sound on" : "Turn on sound";
    button.classList.toggle("on", soundOn);
}

byId("sound").addEventListener("click", () => {
    soundOn = !soundOn;
    localStorage.setItem(SOUND_KEY, soundOn ? "1" : "0");
    if (soundOn) {
        enableAudio();
        chime();
    }
    updateSoundButton();
});
// Browsers only allow sound after a click; any click on the TV page unlocks it.
document.addEventListener("click", () => { if (soundOn) enableAudio(); });

// ---- Polling ---------------------------------------------------------------
async function refresh() {
    const status = byId("status");
    try {
        const response = await fetch("/api/display/board", { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const fullBoard = await response.json();
        if (picking) {
            renderPicker(fullBoard);
            status.textContent = "Choose a clinic";
            return;
        }
        const board = filterBoard(fullBoard);
        if (!showAll && board.clinics[0]) {
            byId("board-title").textContent = board.clinics[0].clinicName;
            document.title = `Now Serving · ${board.clinics[0].clinicName}`;
        }

        const newCalls = findNewCalls(board);
        // Calls already on screen when the board opens are not announced again.
        const fresh = firstLoad ? new Set() : new Set(newCalls.map((call) => call.tokenNumber));
        render(board, fresh);
        if (!firstLoad && newCalls.length) {
            announcements.push(...newCalls);
            playAnnouncements();
        }
        firstLoad = false;

        status.textContent = `Updated ${new Date().toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", second: "2-digit" })}`;
        status.classList.remove("offline");
    } catch {
        status.textContent = "Reconnecting…";
        status.classList.add("offline");
    } finally {
        setTimeout(refresh, POLL_MS);
    }
}

updateSoundButton();
if (soundOn) enableAudio();
tick();
setInterval(tick, 1000);
refresh();
