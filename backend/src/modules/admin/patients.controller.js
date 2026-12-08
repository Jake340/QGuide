// Admin: everyone who has registered.
const pool = require("../../config/db");

// Patients registered from the mobile app, newest first, with their latest
// check-in (clinic and queue ticket) so admins can see where each one went.
async function listPatients(req, res, next) {
    const parsedLimit = Number.parseInt(req.query.limit, 10);
    const parsedOffset = Number.parseInt(req.query.offset, 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 100) : 50;
    const offset = Number.isFinite(parsedOffset) ? Math.max(parsedOffset, 0) : 0;
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const like = `%${search}%`;

    try {
        const [countRows] = await pool.query(
            `SELECT COUNT(*) AS total FROM patients p
             WHERE ? = '' OR p.full_name LIKE ? OR p.patient_code LIKE ?`,
            [search, like, like]
        );
        const [rows] = await pool.query(
            `SELECT
                p.id,
                p.patient_code AS patientCode,
                p.full_name AS fullName,
                DATE_FORMAT(p.date_of_birth, '%Y-%m-%d') AS dateOfBirth,
                p.contact_number AS contactNumber,
                p.created_at AS registeredAt,
                (SELECT COUNT(*) FROM patient_visits v WHERE v.patient_id = p.id) AS visitCount,
                lv.checked_in_at AS lastCheckedInAt,
                c.clinic_code AS clinicCode,
                c.clinic_name AS clinicName,
                qt.token_number AS tokenNumber,
                DATE_FORMAT(qt.queue_date, '%Y-%m-%d') AS queueDate,
                qt.status AS ticketStatus
             FROM patients p
             LEFT JOIN patient_visits lv ON lv.id = (
                SELECT v.id FROM patient_visits v
                WHERE v.patient_id = p.id
                ORDER BY v.checked_in_at DESC, v.id DESC
                LIMIT 1
             )
             LEFT JOIN clinics c ON c.id = lv.clinic_id
             LEFT JOIN queue_tickets qt ON qt.visit_id = lv.id
             WHERE ? = '' OR p.full_name LIKE ? OR p.patient_code LIKE ?
             ORDER BY p.created_at DESC, p.id DESC
             LIMIT ? OFFSET ?`,
            [search, like, like, limit, offset]
        );

        return res.status(200).json({
            status: "ok",
            pagination: {
                total: Number(countRows[0].total),
                limit,
                offset
            },
            patients: rows.map((row) => ({
                id: String(row.id),
                patientCode: row.patientCode,
                fullName: row.fullName,
                dateOfBirth: row.dateOfBirth,
                contactNumber: row.contactNumber,
                registeredAt: row.registeredAt,
                visitCount: Number(row.visitCount),
                lastVisit: row.lastCheckedInAt ? {
                    checkedInAt: row.lastCheckedInAt,
                    clinicCode: row.clinicCode,
                    clinicName: row.clinicName,
                    tokenNumber: row.tokenNumber,
                    queueDate: row.queueDate,
                    status: row.ticketStatus
                } : null
            }))
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = { listPatients };
