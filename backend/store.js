/**
 * 后端数据持久化：用户与记账数据写入 data/ 目录，重启后自动加载，与云服务器同步
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const ENTRIES_FILE = path.join(DATA_DIR, 'entries.json');

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

/** 从文件恢复：返回 { usersByPhone, usersByOpenid, entriesByUser }，均为普通对象，调用方需转成 Map */
function load() {
  ensureDir();
  let usersByPhone = {};
  let usersByOpenid = {};
  let entriesByUser = {};
  try {
    if (fs.existsSync(USERS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
      usersByPhone = raw.usersByPhone || {};
      usersByOpenid = raw.usersByOpenid || {};
    }
  } catch (e) {
    console.warn('加载 users.json 失败', e.message);
  }
  try {
    if (fs.existsSync(ENTRIES_FILE)) {
      entriesByUser = JSON.parse(fs.readFileSync(ENTRIES_FILE, 'utf8'));
    }
  } catch (e) {
    console.warn('加载 entries.json 失败', e.message);
  }
  return { usersByPhone, usersByOpenid, entriesByUser };
}

/** 保存用户数据（usersByPhone, usersByOpenid） */
function saveUsers(usersByPhone, usersByOpenid) {
  ensureDir();
  try {
    const obj = {
      usersByPhone: mapToObj(usersByPhone),
      usersByOpenid: mapToObj(usersByOpenid)
    };
    fs.writeFileSync(USERS_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (e) {
    console.error('保存 users.json 失败', e);
  }
}

/** 保存记账数据（entriesByUser） */
function saveEntries(entriesByUser) {
  ensureDir();
  try {
    const obj = mapToObj(entriesByUser);
    const normalized = {};
    for (const [uid, list] of Object.entries(obj)) {
      normalized[uid] = Array.isArray(list) ? list : [];
    }
    fs.writeFileSync(ENTRIES_FILE, JSON.stringify(normalized, null, 2), 'utf8');
  } catch (e) {
    console.error('保存 entries.json 失败', e);
  }
}

function mapToObj(m) {
  if (m instanceof Map) {
    return Object.fromEntries(m);
  }
  return m;
}

function objToMap(o) {
  if (o == null || typeof o !== 'object') return new Map();
  return new Map(Object.entries(o));
}

module.exports = {
  load,
  saveUsers,
  saveEntries,
  objToMap,
  DATA_DIR
};
