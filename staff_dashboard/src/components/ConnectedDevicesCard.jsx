// Top bar count of devices on the patients' Wi-Fi (laptop hotspot or router). Admins only.
import { useEffect, useState } from "react";

const DEVICES_REFRESH_MS = 5000;

export function ConnectedDevicesCard({ request }) {
    const [devices, setDevices] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        async function read() {
            try {
                const result = await request("/admin/connected-devices");
                if (!cancelled) {
                    setDevices(result.devices);
                    setFailed(false);
                }
            } catch {
                if (!cancelled) setFailed(true);
            }
        }
        read();
        const timer = window.setInterval(read, DEVICES_REFRESH_MS);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [request]);

    const unknown = failed || !devices?.available;
    const note =
        !devices && !failed
            ? "Checking…"
            : unknown
              ? "Could not read the Wi-Fi"
              : !devices.active
                ? "Patients' Wi-Fi is not set up on this laptop"
                : devices.source === "router"
                  ? "Router Wi-Fi · devices seen in the last few minutes · includes non-patients"
                  : "Hotspot on · updates every 5 seconds · includes non-patients";

    return (
        <div className="devices-pill" title={note}>
            Connected devices <strong>{unknown ? "—" : devices.count}</strong>
        </div>
    );
}
