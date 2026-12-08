// Admin: clinics, queue prefixes, and room details.
const pool = require("../../config/db");
const { validId, parseActive, writeAudit, sendDbConflict } = require("./admin.helpers");

async function listClinics(req, res, next) {
    try {
        const [rows] = await pool.execute(
            `SELECT
                c.id,
                c.clinic_code AS clinicCode,
                c.clinic_name AS clinicName,
                c.token_prefix AS tokenPrefix,
                c.description,
                c.is_active AS isActive,
                c.created_at AS createdAt,
                c.updated_at AS updatedAt,
                r.floor_label AS floorLabel,
                r.room_number AS roomNumber,
                r.directions_text AS directions
             FROM clinics c
             LEFT JOIN clinic_rooms r ON r.id = (
                SELECT cr.id
                FROM clinic_rooms cr
                WHERE cr.clinic_id = c.id
                ORDER BY cr.is_primary DESC, cr.id ASC
                LIMIT 1
             )
             ORDER BY c.clinic_name ASC`
        );

        return res.status(200).json({
            status: "ok",
            clinics: rows.map((row) => ({
                id: String(row.id),
                clinicCode: row.clinicCode,
                clinicName: row.clinicName,
                tokenPrefix: row.tokenPrefix,
                description: row.description,
                isActive: Boolean(Number(row.isActive)),
                location: row.roomNumber || row.floorLabel ? {
                    floorLabel: row.floorLabel,
                    roomNumber: row.roomNumber,
                    directions: row.directions
                } : null,
                createdAt: row.createdAt,
                updatedAt: row.updatedAt
            }))
        });
    } catch (error) {
        return next(error);
    }
}

async function createClinic(req, res, next) {
    const clinicCode = typeof req.body?.clinicCode === "string"
        ? req.body.clinicCode.trim().toUpperCase() : "";
    const clinicName = typeof req.body?.clinicName === "string"
        ? req.body.clinicName.trim() : "";
    const tokenPrefix = typeof req.body?.tokenPrefix === "string"
        ? req.body.tokenPrefix.trim().toUpperCase() : "";
    const description = typeof req.body?.description === "string"
        ? req.body.description.trim() || null : null;
    const floorLabel = typeof req.body?.floorLabel === "string"
        ? req.body.floorLabel.trim() : "";
    const roomNumber = typeof req.body?.roomNumber === "string"
        ? req.body.roomNumber.trim() : "";
    const directions = typeof req.body?.directions === "string"
        ? req.body.directions.trim() || null : null;

    if (!/^[A-Z0-9-]{2,20}$/.test(clinicCode)) {
        return res.status(400).json({ status: "error", message: "clinicCode must contain 2-20 letters, numbers, or hyphens." });
    }
    if (!clinicName || clinicName.length > 150) {
        return res.status(400).json({ status: "error", message: "clinicName is required and must be at most 150 characters." });
    }
    if (!/^[A-Z0-9]{1,8}$/.test(tokenPrefix)) {
        return res.status(400).json({ status: "error", message: "tokenPrefix must contain 1-8 letters or numbers." });
    }
    if (description && description.length > 500) {
        return res.status(400).json({ status: "error", message: "description must be at most 500 characters." });
    }
    if (Boolean(floorLabel) !== Boolean(roomNumber)) {
        return res.status(400).json({ status: "error", message: "Provide both floorLabel and roomNumber, or leave both blank." });
    }
    if (floorLabel.length > 50 || roomNumber.length > 30 || (directions && directions.length > 500)) {
        return res.status(400).json({ status: "error", message: "One or more room location fields exceed their allowed length." });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [insert] = await connection.execute(
            `INSERT INTO clinics (clinic_code, clinic_name, token_prefix, description, is_active)
             VALUES (?, ?, ?, ?, 1)`,
            [clinicCode, clinicName, tokenPrefix, description]
        );
        const clinicId = insert.insertId;

        if (floorLabel && roomNumber) {
            await connection.execute(
                `INSERT INTO clinic_rooms
                    (clinic_id, floor_label, room_number, directions_text, is_primary, is_active)
                 VALUES (?, ?, ?, ?, 1, 1)`,
                [clinicId, floorLabel, roomNumber, directions]
            );
        }

        await writeAudit(connection, req.user.id, "CLINIC_CREATED", "CLINIC", clinicId, {
            clinicCode,
            clinicName,
            tokenPrefix,
            locationProvided: Boolean(floorLabel && roomNumber)
        });
        await connection.commit();

        return res.status(201).json({
            status: "ok",
            message: "Clinic created.",
            clinic: {
                id: String(clinicId),
                clinicCode,
                clinicName,
                tokenPrefix,
                description,
                isActive: true,
                location: floorLabel && roomNumber ? { floorLabel, roomNumber, directions } : null
            }
        });
    } catch (error) {
        await connection.rollback().catch(() => {});
        if (error.code === "ER_DUP_ENTRY") return sendDbConflict(res, error, "Could not create clinic.");
        return next(error);
    } finally {
        connection.release();
    }
}

async function updateClinic(req, res, next) {
    const clinicId = String(req.params.clinicId || "");
    if (!validId(clinicId)) {
        return res.status(400).json({ status: "error", message: "clinicId must be a numeric ID." });
    }

    const body = req.body || {};
    const updates = [];
    const params = [];
    const auditChanges = {};

    if (Object.prototype.hasOwnProperty.call(body, "clinicName")) {
        if (typeof body.clinicName !== "string" || !body.clinicName.trim() || body.clinicName.trim().length > 150) {
            return res.status(400).json({ status: "error", message: "clinicName must be 1-150 characters." });
        }
        updates.push("clinic_name = ?");
        params.push(body.clinicName.trim());
        auditChanges.clinicName = body.clinicName.trim();
    }
    if (Object.prototype.hasOwnProperty.call(body, "tokenPrefix")) {
        const prefix = typeof body.tokenPrefix === "string" ? body.tokenPrefix.trim().toUpperCase() : "";
        if (!/^[A-Z0-9]{1,8}$/.test(prefix)) {
            return res.status(400).json({ status: "error", message: "tokenPrefix must contain 1-8 letters or numbers." });
        }
        updates.push("token_prefix = ?");
        params.push(prefix);
        auditChanges.tokenPrefix = prefix;
    }
    if (Object.prototype.hasOwnProperty.call(body, "description")) {
        const description = typeof body.description === "string" ? body.description.trim() || null : null;
        if (description && description.length > 500) {
            return res.status(400).json({ status: "error", message: "description must be at most 500 characters." });
        }
        updates.push("description = ?");
        params.push(description);
        auditChanges.descriptionUpdated = true;
    }
    if (Object.prototype.hasOwnProperty.call(body, "isActive")) {
        const isActive = parseActive(body.isActive);
        if (isActive === null) {
            return res.status(400).json({ status: "error", message: "isActive must be true or false." });
        }
        updates.push("is_active = ?");
        params.push(isActive ? 1 : 0);
        auditChanges.isActive = isActive;
    }

    const locationKeys = ["floorLabel", "roomNumber", "directions"];
    const locationProvided = locationKeys.some((key) => Object.prototype.hasOwnProperty.call(body, key));
    if (!updates.length && !locationProvided) {
        return res.status(400).json({ status: "error", message: "Provide at least one clinic or location field to update." });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();

        const [clinicRows] = await connection.execute(
            "SELECT id, clinic_code FROM clinics WHERE id = ? FOR UPDATE",
            [clinicId]
        );
        if (!clinicRows.length) {
            await connection.rollback();
            return res.status(404).json({ status: "error", message: "Clinic not found." });
        }

        if (updates.length) {
            params.push(clinicId);
            await connection.execute(
                `UPDATE clinics SET ${updates.join(", ")} WHERE id = ?`,
                params
            );
        }

        if (locationProvided) {
            const [roomRows] = await connection.execute(
                `SELECT id, floor_label AS floorLabel,
                        room_number AS roomNumber, directions_text AS directions
                 FROM clinic_rooms WHERE clinic_id = ?
                 ORDER BY is_primary DESC, id ASC LIMIT 1 FOR UPDATE`,
                [clinicId]
            );
            const current = roomRows[0] || null;
            const floorLabel = Object.prototype.hasOwnProperty.call(body, "floorLabel")
                ? (typeof body.floorLabel === "string" ? body.floorLabel.trim() : "")
                : (current?.floorLabel || "");
            const roomNumber = Object.prototype.hasOwnProperty.call(body, "roomNumber")
                ? (typeof body.roomNumber === "string" ? body.roomNumber.trim() : "")
                : (current?.roomNumber || "");
            const directions = Object.prototype.hasOwnProperty.call(body, "directions")
                ? (typeof body.directions === "string" ? body.directions.trim() || null : null)
                : (current?.directions || null);

            if (Boolean(floorLabel) !== Boolean(roomNumber)) {
                await connection.rollback();
                return res.status(400).json({ status: "error", message: "Provide both floorLabel and roomNumber, or leave both blank." });
            }

            if (!floorLabel && !roomNumber) {
                // Blank room fields mean the location is not configured. Preserve historical
                // visit references by deactivating a room rather than deleting it.
                if (current) {
                    await connection.execute(
                        "UPDATE clinic_rooms SET is_active = 0 WHERE id = ?",
                        [current.id]
                    );
                }
                auditChanges.locationDisabled = true;
            } else {
                if (floorLabel.length > 50 || roomNumber.length > 30 || (directions && directions.length > 500)) {
                    await connection.rollback();
                    return res.status(400).json({ status: "error", message: "Room location fields exceed their allowed length." });
                }

                if (current) {
                    await connection.execute(
                        `UPDATE clinic_rooms
                         SET building_name = NULL, floor_label = ?, room_number = ?, directions_text = ?, is_active = 1
                         WHERE id = ?`,
                        [floorLabel, roomNumber, directions, current.id]
                    );
                } else {
                    await connection.execute(
                        `INSERT INTO clinic_rooms
                            (clinic_id, floor_label, room_number, directions_text, is_primary, is_active)
                         VALUES (?, ?, ?, ?, 1, 1)`,
                        [clinicId, floorLabel, roomNumber, directions]
                    );
                }
                auditChanges.locationUpdated = true;
            }
        }

        await writeAudit(connection, req.user.id, "CLINIC_UPDATED", "CLINIC", clinicId, auditChanges);
        await connection.commit();
        return res.status(200).json({
            status: "ok",
            message: "Clinic updated. Refresh the clinic list to see the saved values."
        });
    } catch (error) {
        await connection.rollback().catch(() => {});
        if (error.code === "ER_DUP_ENTRY") return sendDbConflict(res, error, "Could not update clinic.");
        return next(error);
    } finally {
        connection.release();
    }
}

module.exports = { listClinics, createClinic, updateClinic };
