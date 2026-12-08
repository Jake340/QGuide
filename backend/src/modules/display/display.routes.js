const express = require("express");
const { getBoard } = require("./display.service");

const router = express.Router();

// Public, read-only: the TV board in the waiting area polls this every few seconds.
router.get("/board", async (req, res, next) => {
    try {
        res.set("Cache-Control", "no-store");
        res.status(200).json({ status: "ok", ...(await getBoard()) });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
