const mysql = require('mysql2/promise');

function requiredEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

function getDbConfig() {
  const host = requiredEnv('DB_HOST');
  const port = Number(process.env.DB_PORT || 3306);
  const user = requiredEnv('DB_USER');
  const password = requiredEnv('DB_PASSWORD');
  const database = requiredEnv('DB_NAME');
  return { host, port, user, password, database };
}

let pool;

function getPool() {
  if (pool) return pool;
  const cfg = getDbConfig();
  pool = mysql.createPool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4'
  });
  return pool;
}

async function ensureSchema() {
  const p = getPool();

  // users: phone/openid 二选一或都空（不推荐），user_id 为主键
  await p.execute(`
CREATE TABLE IF NOT EXISTS users (
  user_id VARCHAR(64) PRIMARY KEY,
  phone VARCHAR(32) NULL,
  openid VARCHAR(128) NULL,
  nickName VARCHAR(128) NOT NULL DEFAULT '',
  avatarUrl VARCHAR(512) NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  UNIQUE KEY uk_phone (phone),
  UNIQUE KEY uk_openid (openid),
  KEY idx_updated_at (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  await p.execute(`
CREATE TABLE IF NOT EXISTS sessions (
  token VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  created_at BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  KEY idx_user_id (user_id),
  KEY idx_expires_at (expires_at),
  CONSTRAINT fk_sessions_user_id FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);

  // entries: 每条记录的 payload 用 JSON 存，便于保持与小程序字段一致
  await p.execute(`
CREATE TABLE IF NOT EXISTS entries (
  user_id VARCHAR(64) NOT NULL,
  entry_id VARCHAR(128) NOT NULL,
  ts_created BIGINT NOT NULL DEFAULT 0,
  ts_updated BIGINT NOT NULL DEFAULT 0,
  payload JSON NOT NULL,
  PRIMARY KEY (user_id, entry_id),
  KEY idx_user_updated (user_id, ts_updated),
  CONSTRAINT fk_entries_user_id FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  `);
}

async function upsertUserByOpenid({ openid, user_id, nickName = '', avatarUrl = '' }) {
  const now = Date.now();
  const p = getPool();
  await p.execute(
    `
INSERT INTO users (user_id, openid, nickName, avatarUrl, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?)
ON DUPLICATE KEY UPDATE
  user_id = VALUES(user_id),
  nickName = IF(VALUES(nickName) <> '', VALUES(nickName), nickName),
  avatarUrl = IF(VALUES(avatarUrl) <> '', VALUES(avatarUrl), avatarUrl),
  updated_at = VALUES(updated_at)
    `,
    [user_id, openid, nickName, avatarUrl, now, now]
  );
}

async function upsertUserByPhone({ phone, user_id, nickName = '', avatarUrl = '' }) {
  const now = Date.now();
  const p = getPool();
  await p.execute(
    `
INSERT INTO users (user_id, phone, nickName, avatarUrl, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?)
ON DUPLICATE KEY UPDATE
  user_id = VALUES(user_id),
  nickName = IF(VALUES(nickName) <> '', VALUES(nickName), nickName),
  avatarUrl = IF(VALUES(avatarUrl) <> '', VALUES(avatarUrl), avatarUrl),
  updated_at = VALUES(updated_at)
    `,
    [user_id, phone, nickName, avatarUrl, now, now]
  );
}

async function getUserByOpenid(openid) {
  const p = getPool();
  const [rows] = await p.execute(
    `SELECT user_id, nickName, avatarUrl FROM users WHERE openid = ? LIMIT 1`,
    [openid]
  );
  return rows && rows[0] ? rows[0] : null;
}

async function getUserByPhone(phone) {
  const p = getPool();
  const [rows] = await p.execute(
    `SELECT user_id, nickName, avatarUrl FROM users WHERE phone = ? LIMIT 1`,
    [phone]
  );
  return rows && rows[0] ? rows[0] : null;
}

async function createSession({ token, user_id, ttlHours }) {
  const now = Date.now();
  const expires = now + (Number(ttlHours) || 720) * 3600 * 1000;
  const p = getPool();
  await p.execute(
    `INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`,
    [token, user_id, now, expires]
  );
  return { token, user_id, expires_at: expires };
}

async function getUserIdByToken(token) {
  const p = getPool();
  const now = Date.now();
  const [rows] = await p.execute(
    `SELECT user_id FROM sessions WHERE token = ? AND expires_at > ? LIMIT 1`,
    [token, now]
  );
  return rows && rows[0] ? rows[0].user_id : null;
}

async function listEntriesSince({ user_id, since, limit }) {
  const p = getPool();
  const lim = Math.min(500, Math.max(1, Number(limit) || 500));
  const s = Number(since) || 0;
  const [rows] = await p.execute(
    `
SELECT entry_id, ts_created, ts_updated, payload
FROM entries
WHERE user_id = ? AND ts_updated > ?
ORDER BY ts_updated ASC
LIMIT ?
    `,
    [user_id, s, lim]
  );
  return (rows || []).map(r => ({
    id: r.entry_id,
    ts_created: Number(r.ts_created) || 0,
    ts_updated: Number(r.ts_updated) || 0,
    payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload
  }));
}

async function applyEntryChanges({ user_id, changes }) {
  const p = getPool();
  const conn = await p.getConnection();
  try {
    await conn.beginTransaction();
    for (const c of (changes || [])) {
      if (!c || !c.id) continue;
      if (c.op === 'delete') {
        await conn.execute(`DELETE FROM entries WHERE user_id = ? AND entry_id = ?`, [user_id, c.id]);
        continue;
      }
      if (c.op === 'upsert' && c.payload) {
        const payload = c.payload;
        const tsCreated = Number(payload.ts_created) || 0;
        const tsUpdated = Number(payload.ts_updated || payload.ts_created) || 0;
        await conn.execute(
          `
INSERT INTO entries (user_id, entry_id, ts_created, ts_updated, payload)
VALUES (?, ?, ?, ?, ?)
ON DUPLICATE KEY UPDATE
  ts_created = IF(VALUES(ts_created) <> 0, VALUES(ts_created), ts_created),
  ts_updated = GREATEST(ts_updated, VALUES(ts_updated)),
  payload = IF(VALUES(ts_updated) >= ts_updated, VALUES(payload), payload)
          `,
          [user_id, payload.id, tsCreated, tsUpdated, JSON.stringify(payload)]
        );
      }
    }
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = {
  ensureSchema,
  getPool,
  getUserByOpenid,
  getUserByPhone,
  upsertUserByOpenid,
  upsertUserByPhone,
  createSession,
  getUserIdByToken,
  listEntriesSince,
  applyEntryChanges
};

