// Admin: the record of actions taken in the system.
const pool = require("../../config/db");

function parseJson(value) {
    if (value == null) return null;
    if (typeof value === "object") return value;
    try {
        return JSON.parse(value);
    } catch {
        return null;
    }
}

async function listAuditLogs(req, res, next) {
    const parsedLimit = Number.parseInt(req.query.limit, 10);
    const parsedOffset = Number.parseInt(req.query.offset, 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 50;
    const offset = Number.isFinite(parsedOffset) ? Math.max(parsedOffset, 0) : 0;

    try {
        const [countRows] = await pool.execute("SELECT COUNT(*) AS total FROM audit_logs");
        const [rows] = await pool.execute(
            `SELECT
                al.id,
                al.actor_user_id AS actorUserId,
                u.full_name AS actorName,
                al.action,
                al.entity_type AS entityType,
                al.entity_id AS entityId,
                al.details_json AS details,
                al.ip_address AS ipAddress,
                al.user_agent AS userAgent,
                al.created_at AS createdAt
             FROM audit_logs al
             LEFT JOIN users u ON u.id = al.actor_user_id
             ORDER BY al.created_at DESC, al.id DESC
             LIMIT ? OFFSET ?`,
            [limit, offset]
        );

        return res.status(200).json({
            status: "ok",
            pagination: {
                total: Number(countRows[0].total),
                limit,
                offset
            },
            auditLogs: rows.map((row) => ({
                id: String(row.id),
                actorUserId: row.actorUserId == null ? null : String(row.actorUserId),
                actorName: row.actorName || "System / unavailable account",
                action: row.action,
                entityType: row.entityType,
                entityId: row.entityId == null ? null : String(row.entityId),
                details: parseJson(row.details),
                ipAddress: row.ipAddress,
                userAgent: row.userAgent,
                createdAt: row.createdAt
            }))
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = { listAuditLogs };
