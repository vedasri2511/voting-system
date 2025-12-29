// backend/db.js
const mysql = require('mysql2');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables from .env file
dotenv.config({ path: path.join(__dirname, '.env') });

const pool = mysql.createPool({
  host: 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || 'mysql',
  database: process.env.DB_NAME || 'voting_system',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Convert pool to use promises
const promisePool = pool.promise();

// Test connection
promisePool.getConnection()
  .then(connection => {
    console.log('✅ MySQL Connected');
    connection.release();
  })
  .catch(err => {
    console.error('Failed to connect to the database:', err.message);
    process.exit(1);
  });

module.exports = promisePool;
