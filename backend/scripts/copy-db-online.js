// Copies the local XAMPP database (tables, clinics, rooms, staff and admin
// accounts) to the online MySQL database, e.g. Railway.
//
// Usage (PowerShell, from C:\Projects\Q-Guide):
//   $env:ONLINE_MYSQL_URL = "mysql://root:PASSWORD@HOST:PORT/railway"
//   node backend/scripts/copy-db-online.js
//
// The online database's existing Q-Guide tables are REPLACED. A copy of the
// local data is saved in backup\ first. Passwords are never printed.

const path = require("node:path");
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const readline = require("node:readline/promises");

require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
const mysql = require("mysql2/promise");

const MYSQLDUMP = process.env.MYSQLDUMP_PATH || "C:/xampp/mysql/bin/mysqldump.exe";

async function main() {
    const target = process.env.ONLINE_MYSQL_URL || process.argv[2];
    if (!target || !target.startsWith("mysql://")) {
        throw new Error('Set ONLINE_MYSQL_URL to the online database URL (it starts with "mysql://").');
    }
    const url = new URL(target);
    const shown = `${url.hostname}:${url.port}${url.pathname}`;

    console.log("1/3 Exporting the local database...");
    const dump = execFileSync(
        MYSQLDUMP,
        [
            "-h", process.env.DB_HOST || "127.0.0.1",
            "-P", String(process.env.DB_PORT || 3306),
            "-u", process.env.DB_USER || "root",
            "--single-transaction", "--skip-lock-tables", "--skip-add-locks",
            "--no-tablespaces", "--skip-comments",
            process.env.DB_NAME || "qguide_db"
        ],
        { env: { ...process.env, MYSQL_PWD: process.env.DB_PASSWORD || "" }, maxBuffer: 1 << 28 }
    ).toString("utf8")
        // MariaDB-only line that MySQL does not understand.
        .replace(/^\/\*M!999999.*$/m, "");

    const backupDir = path.resolve(__dirname, "../../backup");
    fs.mkdirSync(backupDir, { recursive: true });
    const backupFile = path.join(backupDir, `local-db-before-online-copy-${Date.now()}.sql`);
    fs.writeFileSync(backupFile, dump);
    console.log(`    Saved a copy to ${backupFile}`);

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(
        `2/3 This REPLACES the Q-Guide tables in the online database ${shown}. Type YES to continue: `
    );
    rl.close();
    if (answer.trim() !== "YES") {
        console.log("Cancelled. Nothing was changed online.");
        return;
    }

    console.log("3/3 Importing into the online database...");
    const conn = await mysql.createConnection({ uri: target, multipleStatements: true });
    try {
        await conn.query("SET FOREIGN_KEY_CHECKS = 0");
        await conn.query(dump);
        await conn.query("SET FOREIGN_KEY_CHECKS = 1");
        const [users] = await conn.query("SELECT role, COUNT(*) AS n FROM users GROUP BY role");
        const [clinics] = await conn.query("SELECT COUNT(*) AS n FROM clinics");
        console.log("Done. Online database now has:");
        users.forEach((row) => console.log(`    ${row.role}: ${row.n} account(s)`));
        console.log(`    Clinics: ${clinics[0].n}`);
    } finally {
        await conn.end();
    }
}

main().catch((error) => {
    console.error("Failed:", error.message);
    process.exit(1);
});
