// Lets a phone on the same Wi-Fi download the Q-Guide Android app from this
// laptop, for testing without a USB cable.
// Usage: node scripts/share-app.js
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");

const PORT = 8080;
const APK_DIR = path.join(__dirname, "..", "..", "mobile_app", "build", "app", "outputs", "flutter-apk");
const FILES = {
    "/q-guide.apk": "app-arm64-v8a-debug.apk",
    "/q-guide-32bit.apk": "app-armeabi-v7a-debug.apk"
};

const addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((net) => net.family === "IPv4" && !net.internal && !net.address.startsWith("169.254."))
    .map((net) => net.address);

const server = http.createServer((req, res) => {
    const name = FILES[req.url];
    const file = name && path.join(APK_DIR, name);
    if (!file || !fs.existsSync(file)) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(`<h2>Q-Guide app</h2><p><a href="/q-guide.apk">Download Q-Guide</a></p>
<p><small>If the phone says the app is not compatible, use the <a href="/q-guide-32bit.apk">32-bit version</a>.</small></p>`);
        return;
    }
    console.log(`${new Date().toLocaleTimeString()} ${req.socket.remoteAddress} downloading ${name}`);
    res.writeHead(200, {
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Length": fs.statSync(file).size,
        "Content-Disposition": `attachment; filename="${path.basename(req.url)}"`
    });
    fs.createReadStream(file).pipe(res);
});

server.on("error", (error) => {
    console.error(`Could not start: ${error.message}`);
    process.exit(1);
});

server.listen(PORT, () => {
    console.log("On the phone's browser, open one of:");
    for (const address of addresses) console.log(`  http://${address}:${PORT}`);
});
