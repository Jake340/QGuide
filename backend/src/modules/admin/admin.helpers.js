// Helpers shared by the admin controllers.

function validId(value) {
    return /^\d{1,20}$/.test(String(value || ""));
}

function parseActive(value) {
    if (value === true || value === 1 || value === "1") return true;
    if (value === false || value === 0 || value === "0") return false;
    return null;
}

async function writeAudit(connection, actorUserId, action, entityType, entityId, details) {
    await connection.execute(
        `INSERT INTO audit_logs
            (actor_user_id, action, entity_type, entity_id, details_json)
         VALUES (?, ?, ?, ?, ?)`,
        [actorUserId, action, entityType, entityId, JSON.stringify(details || {})]
    );
}

function sendDbConflict(res, error, fallbackMessage) {
    if (error && error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({
            status: "error",
            message: "A clinic code, token prefix, username, or email is already in use."
        });
    }
    console.error(fallbackMessage, error.code || error.message);
    return res.status(500).json({ status: "error", message: fallbackMessage });
}

module.exports = { validId, parseActive, writeAudit, sendDbConflict };
