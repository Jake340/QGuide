// Admin: the hospital point and range for arrival alerts.
const pool = require("../../config/db");
const geofenceService = require("../geofence/geofence.service");
const { parseActive, writeAudit } = require("./admin.helpers");

function parseCoordinate(value, limit) {
    if (value === null || value === undefined || value === "") return null;
    const text = String(value).trim();
    if (!/^-?\d{1,3}(\.\d+)?$/.test(text)) return NaN;
    const number = Number(text);
    return Math.abs(number) <= limit ? number : NaN;
}

async function getGeofence(req, res, next) {
    try {
        const geofence = await geofenceService.getSettings();
        return res.status(200).json({ status: "ok", geofence });
    } catch (error) {
        return next(error);
    }
}

async function updateGeofence(req, res, next) {
    const body = req.body || {};
    const latitude = parseCoordinate(body.latitude, 90);
    const longitude = parseCoordinate(body.longitude, 180);
    const radiusMeters = Number(body.radiusMeters);
    const isEnabled = parseActive(body.isEnabled);

    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
        return res.status(400).json({ status: "error", message: "Latitude must be between -90 and 90, and longitude between -180 and 180." });
    }
    if ((latitude === null) !== (longitude === null)) {
        return res.status(400).json({ status: "error", message: "Enter both latitude and longitude, or leave both empty." });
    }
    if (!Number.isInteger(radiusMeters) || radiusMeters < 20 || radiusMeters > 5000) {
        return res.status(400).json({ status: "error", message: "Range must be a whole number from 20 to 5000 meters." });
    }
    if (isEnabled === null) {
        return res.status(400).json({ status: "error", message: "isEnabled must be true or false." });
    }
    if (isEnabled && latitude === null) {
        return res.status(400).json({ status: "error", message: "Enter the latitude and longitude before turning on arrival notifications." });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const geofence = await geofenceService.saveSettings(connection, {
            latitude,
            longitude,
            radiusMeters,
            isEnabled,
            userId: req.user.id
        });
        await writeAudit(connection, req.user.id, "GEOFENCE_UPDATED", "GEOFENCE", geofence.id, {
            latitude,
            longitude,
            radiusMeters,
            isEnabled
        });
        await connection.commit();
        return res.status(200).json({ status: "ok", message: "Arrival range saved.", geofence });
    } catch (error) {
        await connection.rollback();
        return next(error);
    } finally {
        connection.release();
    }
}

module.exports = { getGeofence, updateGeofence };
