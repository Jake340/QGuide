const {
    VALID_STATUSES,
    getAssignedRoom,
    getQueueList,
    callNext,
    changeTicketStatus
} = require("./queue.service");
const { registerPatient } = require("../patients/patient.service");
const { checkInPatient } = require("../checkin/checkin.service");
const { getManilaDate, isValidDate, isValidDateOfBirth } = require("../../utils/dates");
const { validName, validContactNumber } = require("../patients/patient.validation");

function cleanClinicCode(value) {
    return typeof value === "string" ? value.trim().toUpperCase() : "";
}

function sendNoRoom(res) {
    return res.status(403).json({
        status: "error",
        code: "NO_ROOM_ASSIGNED",
        message: "You are not assigned to a room yet. Ask an administrator to assign you."
    });
}

// Staff only ever work in their assigned room's clinic. Admins choose one.
// Runs before the handlers below, which read the result from req.assignedRoom.
async function loadAssignedRoom(req, res, next) {
    try {
        req.assignedRoom = null;
        if (req.user.role === "ADMIN") return next();

        req.assignedRoom = await getAssignedRoom(req.user.id);
        if (!req.assignedRoom) return sendNoRoom(res);
        return next();
    } catch (error) {
        return next(error);
    }
}

function clinicCodeFor(req, requestedCode) {
    return req.assignedRoom ? req.assignedRoom.clinicCode : cleanClinicCode(requestedCode);
}

async function list(req, res, next) {
    try {
        const assignedRoom = req.assignedRoom;
        const clinicCode = clinicCodeFor(req, req.query.clinicCode);
        const queueDate = req.query.date || getManilaDate();
        const status = req.query.status ? String(req.query.status).trim().toUpperCase() : null;

        if (!/^[A-Z0-9-]{1,20}$/.test(clinicCode)) {
            return res.status(400).json({
                status: "error",
                message: "A valid clinicCode query parameter is required."
            });
        }
        if (!isValidDate(queueDate)) {
            return res.status(400).json({
                status: "error",
                message: "date must use YYYY-MM-DD format."
            });
        }
        if (queueDate > getManilaDate()) {
            return res.status(400).json({
                status: "error",
                message: "Future queue dates are not allowed."
            });
        }
        if (status && !VALID_STATUSES.includes(status)) {
            return res.status(400).json({
                status: "error",
                message: `status must be one of: ${VALID_STATUSES.join(", ")}.`
            });
        }

        const result = await getQueueList({ clinicCode, queueDate, status });
        if (result.kind === "clinic_not_found") {
            return res.status(404).json({ status: "error", message: "Clinic not found." });
        }
        if (result.kind === "invalid_status") {
            return res.status(400).json({ status: "error", message: "Invalid queue status." });
        }

        return res.status(200).json({ status: "ok", ...result, assignedRoom });
    } catch (error) {
        return next(error);
    }
}

async function callNextHandler(req, res, next) {
    try {
        const clinicCode = clinicCodeFor(req, req.body?.clinicCode);
        if (!/^[A-Z0-9-]{1,20}$/.test(clinicCode)) {
            return res.status(400).json({
                status: "error",
                message: "A valid clinicCode is required."
            });
        }

        const result = await callNext({
            clinicCode,
            actorUserId: req.user.id
        });

        if (result.kind === "clinic_not_found") {
            return res.status(404).json({ status: "error", message: "Clinic not found or inactive." });
        }
        if (result.kind === "busy") {
            return res.status(503).json({ status: "error", message: "Queue is busy. Retry shortly." });
        }
        if (result.kind === "empty") {
            return res.status(404).json({
                status: "error",
                code: "NO_WAITING_PATIENTS",
                message: "There are no waiting tickets for this clinic today."
            });
        }

        return res.status(200).json({
            status: "ok",
            message: "The next waiting ticket has been called.",
            ticket: result.ticket
        });
    } catch (error) {
        return next(error);
    }
}

async function updateStatus(req, res, next) {
    try {
        const ticketId = String(req.params.ticketId || "");
        const newStatus = typeof req.body?.status === "string"
            ? req.body.status.trim().toUpperCase()
            : "";
        const reason = typeof req.body?.reason === "string" ? req.body.reason.trim() : null;

        if (!/^\d{1,20}$/.test(ticketId)) {
            return res.status(400).json({ status: "error", message: "ticketId must be a numeric ID." });
        }
        if (!VALID_STATUSES.includes(newStatus)) {
            return res.status(400).json({
                status: "error",
                message: `status must be one of: ${VALID_STATUSES.join(", ")}.`
            });
        }
        if (reason && reason.length > 255) {
            return res.status(400).json({ status: "error", message: "reason must be 255 characters or fewer." });
        }

        const result = await changeTicketStatus({
            ticketId,
            newStatus,
            actorUserId: req.user.id,
            reason,
            onlyClinicCode: req.assignedRoom ? req.assignedRoom.clinicCode : null
        });

        if (result.kind === "ticket_not_found") {
            return res.status(404).json({ status: "error", message: "Queue ticket not found." });
        }
        if (result.kind === "other_clinic") {
            return res.status(403).json({ status: "error", message: "This ticket belongs to another clinic." });
        }
        if (result.kind === "invalid_status") {
            return res.status(400).json({ status: "error", message: "Invalid queue status." });
        }
        if (result.kind === "invalid_transition") {
            return res.status(409).json({
                status: "error",
                code: "INVALID_STATUS_TRANSITION",
                message: `Cannot change ticket from ${result.currentStatus} to ${result.requestedStatus}.`,
                currentStatus: result.currentStatus,
                requestedStatus: result.requestedStatus
            });
        }

        return res.status(200).json({
            status: "ok",
            message: "Queue status updated.",
            ticket: result.ticket
        });
    } catch (error) {
        return next(error);
    }
}

// Staff register a patient who could not check in by phone. The ticket joins
// the same daily queue, in the nurse's own clinic.
async function walkIn(req, res, next) {
    try {
        const clinicCode = clinicCodeFor(req, req.body?.clinicCode);
        const fullName = typeof req.body?.fullName === "string" ? req.body.fullName.trim() : "";
        const dateOfBirth = req.body?.dateOfBirth;
        const contactNumber = typeof req.body?.contactNumber === "string" ? req.body.contactNumber.trim() : "";

        if (!/^[A-Z0-9-]{1,20}$/.test(clinicCode)) {
            return res.status(400).json({ status: "error", message: "Choose a clinic." });
        }
        if (!validName(fullName)) {
            return res.status(400).json({ status: "error", message: "Full name must be 2-150 characters." });
        }
        if (!isValidDateOfBirth(dateOfBirth)) {
            return res.status(400).json({ status: "error", message: "Enter a valid date of birth that is not in the future." });
        }
        if (!validContactNumber(contactNumber)) {
            return res.status(400).json({ status: "error", message: "Enter a valid contact number, or leave it blank." });
        }

        const registered = await registerPatient({
            fullName,
            dateOfBirth,
            contactNumber: contactNumber || null,
            staffUserId: req.user.id
        });
        if (registered.kind === "busy") {
            return res.status(503).json({ status: "error", message: "Registration is busy. Please retry shortly." });
        }
        // Name and date of birth may match a different person, so staff must confirm.
        if (registered.kind === "duplicate" && req.body?.useExistingPatient !== true) {
            return res.status(409).json({
                status: "error",
                code: "POSSIBLE_DUPLICATE_PATIENT",
                message: "A patient with this name and date of birth is already registered.",
                existing: registered.existing
            });
        }

        const patientCode = registered.kind === "duplicate"
            ? registered.existing.patientCode
            : registered.patient.patientCode;
        const result = await checkInPatient({
            patientCode,
            dateOfBirth,
            clinicCode,
            arrivalMethod: "STAFF",
            staffUserId: req.user.id
        });

        if (result.kind === "clinic_not_found") {
            return res.status(404).json({ status: "error", message: "Clinic not found or inactive." });
        }
        if (result.kind === "patient_not_found") {
            return res.status(404).json({ status: "error", message: "Patient record not found." });
        }
        if (result.kind === "busy") {
            return res.status(503).json({ status: "error", message: "Check-in is busy. Please retry shortly." });
        }
        if (result.kind === "already_queued") {
            return res.status(409).json({
                status: "error",
                code: "ACTIVE_QUEUE_EXISTS",
                message: "This patient already has an active ticket for this clinic today.",
                patientCode,
                ticket: result.ticket
            });
        }

        return res.status(201).json({ status: "ok", message: "Walk-in patient registered.", ...result });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    loadAssignedRoom,
    walkIn,
    list,
    callNext: callNextHandler,
    updateStatus
};
