const express = require("express");
const authenticateToken = require("../../middleware/auth.middleware");
const authorizeRoles = require("../../middleware/authorize.middleware");
const clinics = require("./clinics.controller");
const staff = require("./staff.controller");
const rooms = require("./rooms.controller");
const audit = require("./audit.controller");
const patients = require("./patients.controller");
const geofence = require("./geofence.controller");
const devices = require("./devices.controller");

const router = express.Router();

// Kept as a simple role-verification endpoint from Step 5.
router.get(
    "/access-check",
    authenticateToken,
    authorizeRoles("ADMIN"),
    (req, res) => {
        return res.status(200).json({
            status: "ok",
            message: "Administrator access verified.",
            user: req.user
        });
    }
);

// All management endpoints below require an active ADMIN token.
router.use(authenticateToken, authorizeRoles("ADMIN"));

router.get("/clinics", clinics.listClinics);
router.post("/clinics", clinics.createClinic);
router.patch("/clinics/:clinicId", clinics.updateClinic);

router.get("/staff", staff.listStaff);
router.post("/staff", staff.createStaff);
router.patch("/staff/:userId", staff.updateStaff);

router.get("/connected-devices", devices.connectedDevices);

router.get("/rooms", rooms.listRooms);
router.patch("/rooms/:roomId", rooms.assignRoomNurse);

router.get("/audit-logs", audit.listAuditLogs);

router.get("/patients", patients.listPatients);

router.get("/geofence", geofence.getGeofence);
router.put("/geofence", geofence.updateGeofence);

module.exports = router;
