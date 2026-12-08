// Data for the public "Now Serving" TV board. It shows queue numbers and
// rooms only, never patient names, because anyone in the waiting area can see it.
const pool = require("../../config/db");
const { getManilaDate } = require("../../utils/dates");

const UP_NEXT_LIMIT = 5;

async function getBoard() {
    const queueDate = getManilaDate();

    const [clinicRows] = await pool.execute(
        `SELECT c.id, c.clinic_code AS clinicCode, c.clinic_name AS clinicName,
                cr.floor_label AS floorLabel, cr.room_number AS roomNumber
         FROM clinics c
         LEFT JOIN clinic_rooms cr ON cr.id = (
             SELECT room.id FROM clinic_rooms room
             WHERE room.clinic_id = c.id AND room.is_active = 1
             ORDER BY room.is_primary DESC, room.id ASC
             LIMIT 1
         )
         WHERE c.is_active = 1
         ORDER BY c.clinic_name ASC`
    );

    const [ticketRows] = await pool.execute(
        `SELECT qt.clinic_id AS clinicId, qt.token_number AS tokenNumber,
                qt.status, qt.sequence_number AS sequenceNumber,
                qt.called_at AS calledAt,
                cr.floor_label AS floorLabel, cr.room_number AS roomNumber
         FROM queue_tickets qt
         INNER JOIN patient_visits pv ON pv.id = qt.visit_id
         LEFT JOIN clinic_rooms cr ON cr.id = pv.clinic_room_id
         WHERE qt.queue_date = ?
           AND qt.status IN ('WAITING', 'CALLED', 'IN_SERVICE')
         ORDER BY qt.sequence_number ASC`,
        [queueDate]
    );

    const room = (row) => (row.roomNumber ? { floorLabel: row.floorLabel, roomNumber: row.roomNumber } : null);

    const clinics = clinicRows.map((clinic) => {
        const tickets = ticketRows.filter((ticket) => ticket.clinicId === clinic.id);
        const nowServing = tickets
            .filter((ticket) => ticket.status === "CALLED" || ticket.status === "IN_SERVICE")
            .sort((a, b) => new Date(b.calledAt || 0) - new Date(a.calledAt || 0))
            .map((ticket) => ({
                tokenNumber: ticket.tokenNumber,
                status: ticket.status,
                calledAt: ticket.calledAt,
                room: room(ticket) || room(clinic)
            }));
        const waiting = tickets.filter((ticket) => ticket.status === "WAITING");

        return {
            clinicCode: clinic.clinicCode,
            clinicName: clinic.clinicName,
            room: room(clinic),
            nowServing,
            upNext: waiting.slice(0, UP_NEXT_LIMIT).map((ticket) => ticket.tokenNumber),
            waitingCount: waiting.length
        };
    });

    return { queueDate, generatedAt: new Date().toISOString(), clinics };
}

module.exports = { getBoard };
