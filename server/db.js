require('dotenv').config();

const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

pool.query('SELECT NOW()')
  .then(result => {
    console.log('PostgreSQL connected!', result.rows[0]);
  })
  .catch(error => {
    console.error('Database connection failed:', error.message);
  });

module.exports = pool;