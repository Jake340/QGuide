const express = require("express");
const { getPublicSettings } = require("./geofence.service");

const router = express.Router();

// The patient app reads the arrival range here. Its location never reaches the API.
router.get("/", async (req, res, next) => {
    try {
        const geofence = await getPublicSettings();
        return res.status(200).json({ status: "ok", geofence });
    } catch (error) {
        return next(error);
    }
});

module.exports = router;
