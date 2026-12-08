const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const path = require("path");
const fs = require("fs");

const apiRoutes = require("./routes/api.routes");

const app = express();

app.disable("x-powered-by");

// Online hosts (Railway, Render) put a proxy in front of the app. TRUST_PROXY=1
// makes req.ip the visitor's address, so rate limits and audit logs work per person.
if (process.env.TRUST_PROXY) {
    app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
}

// Built staff dashboard (staff_dashboard/dist). When it exists, the backend serves it
// at "/", so the whole system runs from one address online.
const dashboardDir = path.join(__dirname, "..", "..", "staff_dashboard", "dist");
const hasDashboard = fs.existsSync(path.join(dashboardDir, "index.html"));

app.use(helmet());

app.use(
    cors({
        origin: process.env.CORS_ORIGIN || "http://localhost:4173"
    })
);

app.use(express.json({ limit: "1mb" }));

if (hasDashboard) {
    app.use(express.static(dashboardDir, { index: "index.html" }));
} else {
    app.get("/", (req, res) => {
        res.status(200).json({
            message: "Q-Guide API is running",
            healthEndpoint: "/api/health",
            loginEndpoint: "/api/auth/login"
        });
    });
}

// Common ways people type the address ("/check-in", "/CheckIn") lead to the same page.
app.get(/^\/check[-_]?in\/?$/i, (req, res, next) => {
    if (req.path === "/checkin/") return next();
    return res.redirect(302, "/checkin/");
});

// Patient page opened by the Wi-Fi sign-in screen. Its files must load over the
// plain HTTP that sign-in screens start on, so they are not upgraded to HTTPS.
app.use(
    "/checkin",
    helmet.contentSecurityPolicy({
        directives: { upgradeInsecureRequests: null }
    }),
    express.static(path.join(__dirname, "..", "public", "checkin"))
);

// "Now Serving" board for the TV in the waiting area (same plain-HTTP rule).
app.use(
    "/display",
    helmet.contentSecurityPolicy({
        directives: { upgradeInsecureRequests: null }
    }),
    express.static(path.join(__dirname, "..", "public", "display"))
);

app.use("/api", apiRoutes);

app.use((req, res) => {
    res.status(404).json({
        status: "error",
        message: `Route not found: ${req.method} ${req.originalUrl}`
    });
});

app.use((err, req, res, next) => {
    console.error(
        "Unhandled server error:",
        err.code || err.message
    );

    if (res.headersSent) {
        return next(err);
    }

    res.status(500).json({
        status: "error",
        message: "Internal server error."
    });
});

module.exports = app;