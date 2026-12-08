// Admin: how many devices are on the Wi-Fi hotspot.
const { getConnectedDevices } = require("../network/connected-devices.service");

async function connectedDevices(req, res, next) {
    try {
        const devices = await getConnectedDevices();
        return res.status(200).json({ status: "ok", devices });
    } catch (error) {
        return next(error);
    }
}

module.exports = { connectedDevices };
