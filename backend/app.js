/**
 * 阿旺记账 - 后端 API（最小可运行版）
 * 提供：POST /auth/login、/auth/send-sms、/auth/phone-login、GET/POST /entries
 * 数据持久化到 data/ 目录，重启不丢；与小程序 scaffold 的 services/auth.js 对接
 */
// 显式从 backend 目录加载 .env（避免 pm2 在 /root 作为 cwd 时找不到）
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const https = require('https');
const store = require('./store');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// 环境变量（可选）：配置后使用真实微信登录
const WECHAT_APP_ID = process.env.WECHAT_APP_ID || '';
const WECHAT_APP_SECRET = process.env.WECHAT_APP_SECRET || '';

// 内存存储；用户与记账数据从 data/ 加载并定时写回
const smsStore = new Map();   // phone -> { code, expires }（不持久化）
const tokenToUserId = new Map(); // token -> user_id（不持久化，重启后需重新登录）
const useMySQL = !!process.env.DB_HOST;
const { usersByPhone, usersByOpenid, entriesByUser } = (() => {
  // 未配置数据库时，继续兼容旧版本地 data/ 持久化
  if (useMySQL) return { usersByPhone: null, usersByOpenid: null, entriesByUser: null };
  const raw = store.load();
  return {
    usersByPhone: store.objToMap(raw.usersByPhone),
    usersByOpenid: store.objToMap(raw.usersByOpenid),
    entriesByUser: store.objToMap(raw.entriesByUser)
  };
})();

/** 从请求头解析 token，返回 user_id，无效则 null */
async function getUserIdFromReq(req) {
  const auth = req.headers.authorization || req.headers.Authorization || '';
  const token = (auth.match(/Bearer\s+(.+)/i) || [])[1];
  if (!token) return null;
  if (useMySQL) return await db.getUserIdByToken(token);
  return tokenToUserId.get(token) || null;
}

app.use(cors());
app.use(express.json());

function randomToken() {
  return 'tk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 12);
}

function randomUserId(prefix) {
  return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ---------- 微信 code 换 openid ----------
function getWechatSession(code) {
  if (!WECHAT_APP_ID || !WECHAT_APP_SECRET) return Promise.resolve(null);
  const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${WECHAT_APP_ID}&secret=${WECHAT_APP_SECRET}&js_code=${code}&grant_type=authorization_code`;
  return new Promise((resolve) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.openid) {
            resolve({ openid: json.openid, session_key: json.session_key, unionid: json.unionid });
          } else {
            console.warn('jscode2session no openid, errcode/errmsg:', json.errcode, json.errmsg);
            resolve(null);
          }
        } catch (e) {
          console.error('jscode2session parse error:', e && e.message ? e.message : e);
          resolve(null);
        }
      });
    }).on('error', () => resolve(null));
  });
}

// ---------- POST /auth/login（微信一键登录）----------
app.post('/auth/login', async (req, res) => {
  try {
    const { code, userInfo } = req.body || {};
    if (!code) {
      return res.status(400).json({ code: 'INVALID', message: '缺少 code' });
    }

    if (useMySQL) {
      await db.ensureSchema();
    }

    const session = await getWechatSession(code);
    let user_id, nickName = '', avatarUrl = '';

    if (session && session.openid) {
      if (useMySQL) {
        const existing = await db.getUserByOpenid(session.openid);
        if (!existing) {
          user_id = randomUserId('wx');
          nickName = userInfo?.nickName || '';
          avatarUrl = userInfo?.avatarUrl || '';
        } else {
          user_id = existing.user_id;
          nickName = existing.nickName || userInfo?.nickName || '';
          avatarUrl = existing.avatarUrl || userInfo?.avatarUrl || '';
        }
        await db.upsertUserByOpenid({
          openid: session.openid,
          user_id,
          nickName: userInfo?.nickName || nickName || '',
          avatarUrl: userInfo?.avatarUrl || avatarUrl || ''
        });
      } else {
        let user = usersByOpenid.get(session.openid);
        if (!user) {
          user_id = randomUserId('wx');
          user = { user_id, nickName: userInfo?.nickName || '', avatarUrl: userInfo?.avatarUrl || '' };
          usersByOpenid.set(session.openid, user);
        } else {
          user_id = user.user_id;
          nickName = user.nickName || userInfo?.nickName || '';
          avatarUrl = user.avatarUrl || userInfo?.avatarUrl || '';
          if (userInfo?.nickName) user.nickName = userInfo.nickName;
          if (userInfo?.avatarUrl) user.avatarUrl = userInfo.avatarUrl;
        }
      }
    } else {
      /**
       * 未配置微信或 code 无效：开发环境使用“固定 dev 用户”
       * 解决：每次登录都生成新 user_id 导致“登录后数据全无”的错觉。
       */
      const devOpenid = '__dev_openid__';
      if (useMySQL) {
        const existing = await db.getUserByOpenid(devOpenid);
        if (!existing) {
          user_id = randomUserId('dev');
          nickName = userInfo?.nickName || '';
          avatarUrl = userInfo?.avatarUrl || '';
        } else {
          user_id = existing.user_id;
          nickName = existing.nickName || userInfo?.nickName || '';
          avatarUrl = existing.avatarUrl || userInfo?.avatarUrl || '';
        }
        await db.upsertUserByOpenid({
          openid: devOpenid,
          user_id,
          nickName: userInfo?.nickName || nickName || '',
          avatarUrl: userInfo?.avatarUrl || avatarUrl || ''
        });
      } else {
        let user = usersByOpenid.get(devOpenid);
        if (!user) {
          user_id = randomUserId('dev');
          user = { user_id, nickName: userInfo?.nickName || '', avatarUrl: userInfo?.avatarUrl || '' };
          usersByOpenid.set(devOpenid, user);
        } else {
          user_id = user.user_id;
          nickName = user.nickName || userInfo?.nickName || '';
          avatarUrl = user.avatarUrl || userInfo?.avatarUrl || '';
          if (userInfo?.nickName) user.nickName = userInfo.nickName;
          if (userInfo?.avatarUrl) user.avatarUrl = userInfo.avatarUrl;
        }
      }
    }

    const token = randomToken();
    if (useMySQL) {
      await db.createSession({ token, user_id, ttlHours: Number(process.env.TOKEN_TTL_HOURS || 720) });
    } else {
      tokenToUserId.set(token, user_id);
      store.saveUsers(usersByPhone, usersByOpenid);
    }
    res.json({
      token,
      user_id,
      last_sync_ts: 0,
      nickName: nickName || undefined,
      avatarUrl: avatarUrl || undefined
    });
  } catch (e) {
    console.error('/auth/login', e);
    res.status(500).json({ code: 'SERVER', message: '登录失败' });
  }
});

// ---------- POST /auth/send-sms（发送验证码）----------
app.post('/auth/send-sms', (req, res) => {
  try {
    const { phone } = req.body || {};
    if (!/^1\d{10}$/.test(phone)) {
      return res.status(400).json({ success: false, message: '手机号格式错误' });
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    smsStore.set(phone, { code, expires: Date.now() + 5 * 60 * 1000 });
    console.log('[dev] 验证码 %s -> %s（5分钟有效）', phone, code);
    res.json({ success: true });
  } catch (e) {
    console.error('/auth/send-sms', e);
    res.status(500).json({ success: false, message: '发送失败' });
  }
});

// ---------- POST /auth/phone-login（手机号登录/注册）----------
app.post('/auth/phone-login', async (req, res) => {
  try {
    const { phone, code } = (req.body || {});
    if (!/^1\d{10}$/.test(phone)) {
      return res.status(400).json({ code: 'INVALID', message: '手机号格式错误' });
    }
    const stored = smsStore.get(phone);
    if (!stored || stored.expires < Date.now()) {
      return res.status(400).json({ code: 'INVALID', message: '验证码已过期，请重新获取' });
    }
    if (stored.code !== String(code)) {
      return res.status(400).json({ code: 'INVALID', message: '验证码错误' });
    }
    smsStore.delete(phone);

    if (useMySQL) {
      await db.ensureSchema();
    }

    let user;
    if (useMySQL) {
      user = await db.getUserByPhone(phone);
      if (!user) {
        user = { user_id: randomUserId('phone'), nickName: `用户${phone.slice(-4)}`, avatarUrl: '' };
      }
      await db.upsertUserByPhone({ phone, user_id: user.user_id, nickName: user.nickName, avatarUrl: user.avatarUrl || '' });
    } else {
      user = usersByPhone.get(phone);
      if (!user) {
        user = {
          user_id: randomUserId('phone'),
          nickName: `用户${phone.slice(-4)}`,
          avatarUrl: ''
        };
        usersByPhone.set(phone, user);
      }
    }

    const token = randomToken();
    if (useMySQL) {
      await db.createSession({ token, user_id: user.user_id, ttlHours: Number(process.env.TOKEN_TTL_HOURS || 720) });
    } else {
      tokenToUserId.set(token, user.user_id);
      store.saveUsers(usersByPhone, usersByOpenid);
    }
    res.json({
      token,
      user_id: user.user_id,
      last_sync_ts: 0,
      nickName: user.nickName,
      avatarUrl: user.avatarUrl || undefined
    });
  } catch (e) {
    console.error('/auth/phone-login', e);
    res.status(500).json({ code: 'SERVER', message: '登录失败' });
  }
});

// ---------- 记账数据：按用户拉取与同步（登录后数据不丢）----------
/** GET /entries?since=ts&limit=500 拉取该用户 since 之后的记录 */
app.get('/entries', async (req, res) => {
  const user_id = await getUserIdFromReq(req);
  if (!user_id) return res.status(401).json({ code: 'UNAUTHORIZED', message: '请先登录' });

  const since = Number(req.query.since) || 0;
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 500));

  if (useMySQL) {
    await db.ensureSchema();
    const rows = await db.listEntriesSince({ user_id, since, limit });
    const serverChanges = rows.map(r => ({
      id: r.id,
      op: 'upsert',
      ts_updated: r.ts_updated || r.ts_created || 0,
      payload: r.payload
    }));
    return res.json({ serverChanges, serverTime: Date.now() });
  }

  let list = entriesByUser.get(user_id) || [];
  list = list.filter(e => (e.ts_updated || e.ts_created || 0) > since);
  list.sort((a, b) => (a.ts_updated || a.ts_created || 0) - (b.ts_updated || b.ts_created || 0));
  const serverChanges = list.slice(-limit).map(e => ({ id: e.id, op: 'upsert', ts_updated: e.ts_updated || e.ts_created, payload: e }));
  res.json({ serverChanges, serverTime: Date.now() });
});

/** POST /entries/sync 上传变更并拉取服务端增量 */
app.post('/entries/sync', async (req, res) => {
  const user_id = await getUserIdFromReq(req);
  if (!user_id) return res.status(401).json({ code: 'UNAUTHORIZED', message: '请先登录' });

  const { since = 0, changes = [] } = req.body || {};

  if (useMySQL) {
    await db.ensureSchema();
    await db.applyEntryChanges({ user_id, changes });
    const rows = await db.listEntriesSince({ user_id, since, limit: 500 });
    const serverChanges = rows.map(r => ({
      id: r.id,
      op: 'upsert',
      ts_updated: r.ts_updated || r.ts_created || 0,
      payload: r.payload
    }));
    return res.json({ serverChanges, serverTime: Date.now() });
  }

  let list = entriesByUser.get(user_id) || [];
  const map = new Map(list.map(e => [e.id, e]));
  (changes || []).forEach(c => {
    if (c.op === 'delete') {
      map.delete(c.id);
    } else if (c.op === 'upsert' && c.payload) {
      const existing = map.get(c.payload.id);
      const ts = c.payload.ts_updated || c.payload.ts_created || 0;
      if (!existing || (existing.ts_updated || existing.ts_created || 0) <= ts) {
        map.set(c.payload.id, c.payload);
      }
    }
  });
  list = Array.from(map.values());
  entriesByUser.set(user_id, list);
  store.saveEntries(entriesByUser);
  const serverChanges = list
    .filter(e => (e.ts_updated || e.ts_created || 0) > since)
    .sort((a, b) => (a.ts_updated || a.ts_created || 0) - (b.ts_updated || b.ts_created || 0))
    .map(e => ({ id: e.id, op: 'upsert', ts_updated: e.ts_updated || e.ts_created, payload: e }));
  res.json({ serverChanges, serverTime: Date.now() });
});

// ---------- 健康检查（可选）----------
app.get('/health', (req, res) => {
  res.json({ ok: true, ts: Date.now() });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('阿旺记账 API 已启动: http://0.0.0.0:%s', PORT);
  if (!WECHAT_APP_ID || !WECHAT_APP_SECRET) {
    console.log('未配置微信登录环境变量，将使用模拟用户（仅适合本地调试）');
  } else {
    console.log('已配置微信登录环境变量（请勿向日志或仓库写入密钥）');
  }
  if (useMySQL) {
    console.log('已检测到 DB_HOST，后端将使用 MySQL 持久化（users/sessions/entries）');
  } else {
    console.log('未配置 DB_HOST，后端将使用本地 data/ 持久化（不适合多机/支付级部署）');
  }
});
