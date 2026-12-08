const { execFile } = require("node:child_process");
const path = require("node:path");

const SCRIPT = path.join(__dirname, "..", "..", "..", "scripts", "hotspot-clients.ps1");
const CACHE_MS = 3000;

let lastResult = null;
let lastReadAt = 0;
let pending = null;

function readHotspot() {
    return new Promise((resolve) => {
        if (process.platform !== "win32") {
            resolve({ available: false, active: false, count: 0 });
            return;
        }
        execFile(
            "powershell.exe",
            ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", SCRIPT],
            { timeout: 15000, windowsHide: true },
            (error, stdout) => {
                try {
                    if (error) throw error;
                    const { active, count, source } = JSON.parse(stdout);
                    resolve({ available: true, active: Boolean(active), source: source || "hotspot", count: Number(count) || 0 });
                } catch (readError) {
                    console.error("Could not read hotspot devices:", readError.message);
                    resolve({ available: false, active: false, count: 0 });
                }
            }
        );
    });
}

// Several open dashboards share one reading, so each poll does not start PowerShell.
async function getConnectedDevices() {
    if (lastResult && Date.now() - lastReadAt < CACHE_MS) return lastResult;
    if (!pending) {
        pending = readHotspot().then((result) => {
            lastResult = result;
            lastReadAt = Date.now();
            pending = null;
            return result;
        });
    }
    return pending;
}

module.exports = { getConnectedDevices };
