const mysql = require("mysql2/promise");

const poolOptions = {
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
};

// Online (Railway): set MYSQL_URL to the database's connection URL.
// Local (XAMPP): the DB_* values in backend/.env are used.
const pool = process.env.MYSQL_URL
    ? mysql.createPool({ uri: process.env.MYSQL_URL, ...poolOptions })
    : mysql.createPool({
        host: process.env.DB_HOST || "127.0.0.1",
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER || "root",
        password: process.env.DB_PASSWORD || "",
        database: process.env.DB_NAME || "qguide_db",
        ...poolOptions
    });

module.exports = pool;
