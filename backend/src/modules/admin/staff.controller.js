// Admin: staff accounts.
const bcrypt = require("bcryptjs");
const pool = require("../../config/db");
const { validId, parseActive, writeAudit, sendDbConflict } = require("./admin.helpers");

async function listStaff(req, res, next) {
    try {
        const [rows] = await pool.execute(
            `SELECT id, full_name AS fullName, email, username, role,
                    is_active AS isActive, created_at AS createdAt, last_login_at AS lastLoginAt
             FROM users
             WHERE role IN ('STAFF', 'ADMIN')
             ORDER BY created_at DESC, id DESC`
        );
        return res.status(200).json({
            status: "ok",
            staff: rows.map((row) => ({
                id: String(row.id),
                fullName: row.fullName,
                email: row.email,
                username: row.username,
                role: row.role,
                isActive: Boolean(Number(row.isActive)),
                createdAt: row.createdAt,
                lastLoginAt: row.lastLoginAt
            }))
        });
    } catch (error) {
        return next(error);
    }
}

async function createStaff(req, res, next) {
    const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
    const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const emailRaw = typeof req.body?.email === "string" ? req.body.email.trim() : "";
    const email = emailRaw ? emailRaw.toLowerCase() : null;
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const role = typeof req.body?.role === "string" ? req.body.role.trim().toUpperCase() : "STAFF";

    if (!fullName || fullName.length > 150) {
        return res.status(400).json({ status: "error", message: "fullName is required and must be at most 150 characters." });
    }
    if (!/^[A-Za-z0-9._-]{3,80}$/.test(username)) {
        return res.status(400).json({ status: "error", message: "username must be 3-80 characters using letters, numbers, dots, underscores, or hyphens." });
    }
    if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190)) {
        return res.status(400).json({ status: "error", message: "Enter a valid email address or leave it blank." });
    }
    if (!password || password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
        return res.status(400).json({ status: "error", message: "Password must be at least 12 characters and at most 72 UTF-8 bytes for bcrypt." });
    }
    if (!["STAFF", "ADMIN"].includes(role)) {
        return res.status(400).json({ status: "error", message: "role must be STAFF or ADMIN." });
    }

    let passwordHash;
    try {
        passwordHash = await bcrypt.hash(password, 12);
    } catch (error) {
        return next(error);
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [insert] = await connection.execute(
            `INSERT INTO users (full_name, email, username, password_hash, role, is_active)
             VALUES (?, ?, ?, ?, ?, 1)`,
            [fullName, email, username, passwordHash, role]
        );
        await writeAudit(connection, req.user.id, "STAFF_ACCOUNT_CREATED", "USER", insert.insertId, {
            username,
            role
        });
        await connection.commit();
        return res.status(201).json({
            status: "ok",
            message: "Staff account created.",
            staff: {
                id: String(insert.insertId),
                fullName,
                email,
                username,
                role,
                isActive: true
            }
        });
    } catch (error) {
        await connection.rollback().catch(() => {});
        if (error.code === "ER_DUP_ENTRY") return sendDbConflict(res, error, "Could not create staff account.");
        return next(error);
    } finally {
        connection.release();
    }
}

async function updateStaff(req, res, next) {
    const userId = String(req.params.userId || "");
    if (!validId(userId)) {
        return res.status(400).json({ status: "error", message: "userId must be a numeric ID." });
    }

    const hasActive = Object.prototype.hasOwnProperty.call(req.body || {}, "isActive");
    const hasRole = Object.prototype.hasOwnProperty.call(req.body || {}, "role");
    if (!hasActive && !hasRole) {
        return res.status(400).json({ status: "error", message: "Provide isActive or role." });
    }

    const desiredActive = hasActive ? parseActive(req.body.isActive) : null;
    const desiredRole = hasRole && typeof req.body.role === "string"
        ? req.body.role.trim().toUpperCase() : null;
    if (hasActive && desiredActive === null) {
        return res.status(400).json({ status: "error", message: "isActive must be true or false." });
    }
    if (hasRole && !["STAFF", "ADMIN"].includes(desiredRole)) {
        return res.status(400).json({ status: "error", message: "role must be STAFF or ADMIN." });
    }
    if (String(req.user.id) === userId && ((hasActive && desiredActive === false) || (hasRole && desiredRole !== "ADMIN"))) {
        return res.status(400).json({ status: "error", message: "You cannot deactivate your own account or remove your own ADMIN role." });
    }

    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        const [rows] = await connection.execute(
            `SELECT id, username, role, is_active AS isActive
             FROM users WHERE id = ? AND role IN ('STAFF', 'ADMIN') FOR UPDATE`,
            [userId]
        );
        if (!rows.length) {
            await connection.rollback();
            return res.status(404).json({ status: "error", message: "Staff account not found." });
        }

        const user = rows[0];
        if (String(req.user.id) === userId && user.role === "ADMIN" && hasRole && desiredRole !== "ADMIN") {
            await connection.rollback();
            return res.status(400).json({ status: "error", message: "You cannot remove your own ADMIN role." });
        }

        const updates = [];
        const params = [];
        const changes = {};
        if (hasActive) {
            updates.push("is_active = ?");
            params.push(desiredActive ? 1 : 0);
            changes.isActive = desiredActive;
        }
        if (hasRole) {
            updates.push("role = ?");
            params.push(desiredRole);
            changes.role = desiredRole;
        }
        params.push(userId);
        await connection.execute(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`, params);
        // Only an active STAFF account can be a room's assigned nurse.
        if ((hasActive && !desiredActive) || (hasRole && desiredRole !== "STAFF")) {
            await connection.execute(
                "UPDATE clinic_rooms SET assigned_user_id = NULL WHERE assigned_user_id = ?",
                [userId]
            );
        }
        await writeAudit(connection, req.user.id, "STAFF_ACCOUNT_UPDATED", "USER", userId, {
            username: user.username,
            ...changes
        });
        await connection.commit();
        return res.status(200).json({ status: "ok", message: "Staff account updated." });
    } catch (error) {
        await connection.rollback().catch(() => {});
        if (error.code === "ER_DUP_ENTRY") return sendDbConflict(res, error, "Could not update staff account.");
        return next(error);
    } finally {
        connection.release();
    }
}

module.exports = { listStaff, createStaff, updateStaff };
