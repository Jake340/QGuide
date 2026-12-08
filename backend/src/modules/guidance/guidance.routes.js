const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { patientLimit } = require("../../utils/rateLimits");
const guidanceController = require("./guidance.controller");

const router = express.Router();

// The patient page checks every 15 seconds, or 60 times in this window per phone.
const queueStatusLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: patientLimit(240),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        status: "error",
        message: "Too many queue-status requests. Try again later."
    }
});

router.get("/clinics/:clinicCode", guidanceController.clinic);
router.post("/queue-status", queueStatusLimiter, guidanceController.queueStatus);

module.exports = router;
