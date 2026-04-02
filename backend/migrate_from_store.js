/**
 * 一次性迁移：把 backend/data/ 下的 users.json、entries.json 导入 MySQL。
 *
 * 使用方法：
 * 1) 配置 backend/.env（DB_HOST/DB_USER/DB_PASSWORD/DB_NAME）
 * 2) node migrate_from_store.js
 *
 * 说明：迁移为幂等（重复运行不会重复插入 entries，会按 (user_id, entry_id) upsert）。
 */
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const store = require('./store');
const db = require('./db');

async function main() {
  if (!process.env.DB_HOST) {
    console.error('未配置 DB_HOST，无法迁移。请先在 backend/.env 中配置数据库连接信息。');
    process.exit(1);
  }

  await db.ensureSchema();
  const raw = store.load();
  const usersByPhone = store.objToMap(raw.usersByPhone);
  const usersByOpenid = store.objToMap(raw.usersByOpenid);
  const entriesByUser = store.objToMap(raw.entriesByUser);

  let usersCount = 0;
  for (const [phone, u] of usersByPhone.entries()) {
    if (!u || !u.user_id) continue;
    await db.upsertUserByPhone({
      phone,
      user_id: u.user_id,
      nickName: u.nickName || '',
      avatarUrl: u.avatarUrl || ''
    });
    usersCount += 1;
  }
  for (const [openid, u] of usersByOpenid.entries()) {
    if (!u || !u.user_id) continue;
    await db.upsertUserByOpenid({
      openid,
      user_id: u.user_id,
      nickName: u.nickName || '',
      avatarUrl: u.avatarUrl || ''
    });
    usersCount += 1;
  }

  let entriesCount = 0;
  for (const [user_id, list] of entriesByUser.entries()) {
    const arr = Array.isArray(list) ? list : [];
    if (!arr.length) continue;
    const changes = arr.map(e => ({ op: 'upsert', id: e.id, payload: e }));
    // 分批，避免一次事务过大
    const batchSize = 300;
    for (let i = 0; i < changes.length; i += batchSize) {
      const batch = changes.slice(i, i + batchSize);
      await db.applyEntryChanges({ user_id, changes: batch });
      entriesCount += batch.length;
    }
  }

  console.log('迁移完成。users(upsert)=%d, entries(upsert)=%d', usersCount, entriesCount);
}

main().catch((e) => {
  console.error('迁移失败：', e);
  process.exit(1);
});

