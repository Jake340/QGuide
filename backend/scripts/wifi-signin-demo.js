// Demo stand-in for a captive portal router. It answers the internet test that
// phones run on joining Wi-Fi with a redirect, so the phone shows its own
// "Sign in to Wi-Fi network" notification, which opens the Q-Guide check-in page.
//
// Like a real captive portal it also answers every DNS lookup from the hotspot
// with this PC, so phones get no internet while it runs. Without that, phones
// such as OPPO also test a secure Google address through the shared internet,
// see it work, and never show the sign-in notification.
//
// Two modes:
// - LOCAL (default): the check-in page is on this laptop (http://<ip>:3000/checkin/).
//   No internet is needed.
// - HYBRID: set QGUIDE_ONLINE_URL to the online system, e.g.
//   https://qguide-production.up.railway.app. The popup then opens the ONLINE
//   check-in page. Only that online address is let through for phones; every
//   other address still points here, so phones keep showing the sign-in popup.
//   The router must be connected to the internet.
//
// Optional settings:
//   QGUIDE_TRUSTED_IPS   comma-separated devices that get normal internet
//                        (e.g. the TV or the nurse's PC). This laptop always does.
//   QGUIDE_UPSTREAM_DNS  real DNS servers used in hybrid mode (default 8.8.8.8,1.1.1.1).
//   QGUIDE_HTTP_PORT / QGUIDE_DNS_PORT   only for testing (defaults 80 / 53).
//
// Setup and removal: see wifi-signin-hosts.ps1 in this folder.
// Usage: node scripts/wifi-signin-demo.js
const dgram = require("dgram");
const http = require("http");

const HOTSPOT_IP = process.env.QGUIDE_HOTSPOT_IP || "192.168.137.1";
const ONLINE_URL = (process.env.QGUIDE_ONLINE_URL || "").trim().replace(/\/+$/, "");
const ONLINE_HOST = ONLINE_URL ? new URL(ONLINE_URL).hostname.toLowerCase() : "";
const CHECKIN_URL = ONLINE_URL ? `${ONLINE_URL}/checkin/` : `http://${HOTSPOT_IP}:3000/checkin/`;
const UPSTREAM_DNS = (process.env.QGUIDE_UPSTREAM_DNS || "8.8.8.8,1.1.1.1")
    .split(",").map((ip) => ip.trim()).filter(Boolean);
const TRUSTED = new Set(
    [HOTSPOT_IP, "127.0.0.1", ...(process.env.QGUIDE_TRUSTED_IPS || "").split(",")]
        .map((ip) => ip.trim())
        .filter(Boolean)
);
const HTTP_PORT = Number(process.env.QGUIDE_HTTP_PORT || 80);
const DNS_PORT = Number(process.env.QGUIDE_DNS_PORT || 53);

function exitOnError(error) {
    console.error(error.code === "EADDRNOTAVAIL"
        ? `Turn on Mobile Hotspot first: this PC does not have the address ${HOTSPOT_IP} yet.`
        : `Could not start: ${error.message}`);
    process.exit(1);
}

const server = http.createServer((req, res) => {
    console.log(`${new Date().toLocaleTimeString()} ${req.socket.remoteAddress} ${req.headers.host}${req.url}`);
    res.writeHead(302, { Location: CHECKIN_URL, "Cache-Control": "no-store" });
    res.end();
});

server.on("error", exitOnError);

// Only the hotspot address, so nothing else on other networks can reach this.
server.listen(HTTP_PORT, HOTSPOT_IP, () => {
    console.log(ONLINE_URL ? "HYBRID mode (online system)." : "LOCAL mode (this laptop).");
    console.log(`Wi-Fi sign-in demo running. Phones on the hotspot are sent to ${CHECKIN_URL}`);
});

// Reads the looked-up name and the end of the question section.
function parseQuestion(query) {
    if (query.length < 12 || query.readUInt16BE(4) !== 1) return null;
    const labels = [];
    let end = 12;
    while (end < query.length && query[end] !== 0) {
        labels.push(query.subarray(end + 1, end + 1 + query[end]).toString("latin1"));
        end += query[end] + 1;
    }
    end += 5; // zero label, type, class
    if (end > query.length) return null;
    return { name: labels.join(".").toLowerCase(), end, type: query.readUInt16BE(end - 4) };
}

// Answers A lookups with the hotspot address and everything else with no
// records. A short TTL lets phones recover quickly once the demo stops.
const hotspotBytes = HOTSPOT_IP.split(".").map(Number);

function dnsReply(query, question) {
    const { end, type } = question;
    const header = Buffer.alloc(12);
    query.copy(header, 0, 0, 2);
    header.writeUInt16BE(0x8180 | (query.readUInt16BE(2) & 0x0100), 2);
    header.writeUInt16BE(1, 4);
    header.writeUInt16BE(type === 1 ? 1 : 0, 6);

    const parts = [header, query.subarray(12, end)];
    if (type === 1) {
        const answer = Buffer.from([0xc0, 0x0c, 0, 1, 0, 1, 0, 0, 0, 10, 0, 4, ...hotspotBytes]);
        parts.push(answer);
    }
    return Buffer.concat(parts);
}

// Addresses phones use for their "do I have internet?" test. These are always
// answered with this laptop, even for trusted devices, so the sign-in popup
// always appears and the start script can test it from the laptop itself.
const PHONE_CHECKS = [
    "connectivitycheck.gstatic.com",
    "connectivitycheck.android.com",
    "clients3.google.com",
    "connect.rom.miui.com",
    "conn1.oppomobile.com",
    "conn2.oppomobile.com",
    "wifi.vivo.com.cn",
    "connectivitycheck.platform.hicloud.com",
    "captive.apple.com"
];

// Hybrid mode: should this lookup get the real answer from the internet?
function passThrough(name, fromIp) {
    if (!ONLINE_URL) return false;
    if (PHONE_CHECKS.includes(name)) return false;
    if (TRUSTED.has(fromIp)) return true;
    return name === ONLINE_HOST || name.endsWith(`.${ONLINE_HOST}`);
}

// Sends the query to the real DNS servers and relays the first answer back.
// Two servers, so one blocked or slow server does not break the sign-in.
function forward(query, from) {
    const upstream = dgram.createSocket("udp4");
    let done = false;
    const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        upstream.close();
    };
    const timer = setTimeout(finish, 4000);
    upstream.on("error", finish);
    upstream.on("message", (reply) => {
        if (done) return;
        dns.send(reply, from.port, from.address);
        finish();
    });
    UPSTREAM_DNS.forEach((server) => upstream.send(query, 53, server));
}

const dns = dgram.createSocket("udp4");
dns.on("error", exitOnError);
dns.on("message", (query, from) => {
    const question = parseQuestion(query);
    if (!question) return;
    if (passThrough(question.name, from.address)) return forward(query, from);
    dns.send(dnsReply(query, question), from.port, from.address);
});
dns.bind(DNS_PORT, HOTSPOT_IP, () => {
    console.log(ONLINE_URL
        ? `Phones can reach only ${ONLINE_HOST} until the demo stops. Trusted devices: ${[...TRUSTED].join(", ")}`
        : "Phones on the hotspot get no internet until the demo stops.");
});
