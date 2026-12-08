// Admin: each room's assigned nurse.
const pool = require("../../config/db");
const { validId, writeAudit } = require("./admin.helpers");

async function listRooms(req, res, next) {
    try {
        const [rows] = await pool.execute(
            `SELECT r.id, r.floor_label AS floorLabel, r.room_number AS roomNumber,
                    c.clinic_code AS clinicCode, c.clinic_name AS clinicName,
                    r.assigned_user_id AS assignedUserId, u.full_name AS assignedName
             FROM clinic_rooms r
             JOIN clinics c ON c.id = r.clinic_id
             LEFT JOIN users u ON u.id = r.assigned_user_id
             WHERE r.is_active = 1 AND c.is_active = 1
             ORDER BY c.clinic_name ASC, r.floor_label ASC, r.room_number ASC`
        );
        return res.status(200).json({
            status: "ok",
            rooms: rows.map((row) => ({
                id: String(row.id),
                floorLabel: row.floorLabel,
                roomNumber: row.roomNumber,
                clinicCode: row.clinicCode,
                clinicName: row.clinicName,
                assignedUserId: row.assignedUserId === null ? null : String(row.assignedUserId),
                assignedName: row.assignedName
            }))
        });
    } catch (error) {
        return next(error);
    }
}

async function assignRoomNurse(req, res, next) {
    const roomId = String(req.params.roomId || "");
    if (!validId(roomId)) {
        return res.status(400).json({ status: "error", message: "roomId must be a numeric ID." });
    }
    const requested = req.body?.assignedUserId;
    const assignedUserId = requested === null || requested === "" ? null : String(requested ?? "");
    if (assignedUserId !== null && !validId(assignedUserId)) {
        return res.status(400).json({ status: "error", message: "assignedUserId must be a staff ID, or null to unassign." });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [roomRows] = await connection.execute(
            "SELECT id, assigned_user_id AS previousUserId FROM clinic_rooms WHERE id = ? AND is_active = 1 FOR UPDATE",
            [roomId]
        );
        if (!roomRows.length) {
            await connection.rollback();
            return res.status(404).json({ status: "error", message: "Room not found." });
        }

        if (assignedUserId !== null) {
            const [userRows] = await connection.execute(
                "SELECT id FROM users WHERE id = ? AND role = 'STAFF' AND is_active = 1 FOR UPDATE",
                [assignedUserId]
            );
            if (!userRows.length) {
                await connection.rollback();
                return res.status(400).json({ status: "error", message: "A room can only be assigned to an active STAFF account." });
            }
        }

        await connection.execute(
            "UPDATE clinic_rooms SET assigned_user_id = ? WHERE id = ?",
            [assignedUserId, roomId]
        );
        await writeAudit(connection, req.user.id, "ROOM_NURSE_ASSIGNED", "CLINIC_ROOM", roomId, {
            previousUserId: roomRows[0].previousUserId === null ? null : String(roomRows[0].previousUserId),
            assignedUserId
        });
        await connection.commit();
        return res.status(200).json({ status: "ok", message: "Room assignment saved." });
    } catch (error) {
        await connection.rollback().catch(() => {});
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ status: "error", message: "This nurse is already assigned to another room. Unassign them there first." });
        }
        return next(error);
    } finally {
        connection.release();
    }
}

module.exports = { listRooms, assignRoomNurse };
