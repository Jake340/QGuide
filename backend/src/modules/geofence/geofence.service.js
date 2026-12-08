const pool = require("../../config/db");

const GEOFENCE_NAME = "EVMC_OPD";
const DEFAULT_RADIUS_METERS = 55;

function mapSettings(row) {
    if (!row) {
        return {
            id: null,
            latitude: null,
            longitude: null,
            radiusMeters: DEFAULT_RADIUS_METERS,
            isEnabled: false,
            updatedAt: null
        };
    }
    return {
        id: String(row.id),
        latitude: row.latitude === null ? null : Number(row.latitude),
        longitude: row.longitude === null ? null : Number(row.longitude),
        radiusMeters: Number(row.radiusMeters),
        isEnabled: Boolean(Number(row.isEnabled)),
        updatedAt: row.updatedAt
    };
}

async function getSettings(db = pool) {
    const [rows] = await db.execute(
        `SELECT id, latitude, longitude,
                radius_meters AS radiusMeters,
                is_enabled AS isEnabled,
                updated_at AS updatedAt
         FROM geofence_settings
         WHERE name = ?
         LIMIT 1`,
        [GEOFENCE_NAME]
    );
    return mapSettings(rows[0]);
}

// The patient app only needs a usable arrival range, or to know there is none.
async function getPublicSettings() {
    const settings = await getSettings();
    if (!settings.isEnabled || settings.latitude === null || settings.longitude === null) {
        return { enabled: false, latitude: null, longitude: null, radiusMeters: null };
    }
    return {
        enabled: true,
        latitude: settings.latitude,
        longitude: settings.longitude,
        radiusMeters: settings.radiusMeters
    };
}

async function saveSettings(connection, { latitude, longitude, radiusMeters, isEnabled, userId }) {
    await connection.execute(
        `INSERT INTO geofence_settings
            (name, latitude, longitude, radius_meters, is_enabled, created_by_user_id)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            latitude = VALUES(latitude),
            longitude = VALUES(longitude),
            radius_meters = VALUES(radius_meters),
            is_enabled = VALUES(is_enabled)`,
        [GEOFENCE_NAME, latitude, longitude, radiusMeters, isEnabled ? 1 : 0, userId]
    );
    return getSettings(connection);
}

module.exports = { getSettings, getPublicSettings, saveSettings };
