const express = require('express');
const axios = require('axios');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const moment = require('moment-timezone');

const app = express();
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static('public'));
app.use(express.urlencoded({ extended: true }));

// mongoose.connect('mongodb://127.0.0.1:27017/mycoolfood');

const User = mongoose.model('User', {
  lineUserId: String,
  name: String,
  pictureUrl: String,
  customerName: String,
  address: String,
  phone: String,
  mapUrl: String,
});
const Order = mongoose.model('Order', {
  lineUserId: String,

  customerName: String,
  address: String,
  phone: String,
  mapUrl: String,

  shipping: String,
  shopId: String,
  pickupPeriod: String,

  items: [
    {
      name: String,
      weight: Number
    }
  ],

  note: String,
  status: String,
  createdAt: Date,

  dimension: {
    width: Number,
    length: Number,
    height: Number,
  },
  weight: Number,


});

const CLIENT_ID = process.env.LINE_CLIENT_ID;
const CLIENT_SECRET = process.env.LINE_CLIENT_SECRET;
const REDIRECT_URI = `${process.env.BASE_URL}/callback`;

const DEMO_PATH = `${process.env.BASE_URL}/detail/orders/`
const pushLineMessage = async (to, text) => {
  try {
    await axios.post(
      'https://api.line.me/v2/bot/message/push',
      {
        to,
        messages: [
          {
            type: 'text',
            text
          }
        ]
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`,
          'Content-Type': 'application/json'
        }
      }
    );
  } catch (err) {
    console.error('LINE PUSH ERROR:', err.response?.data || err.message);
  }
};
const pushLineBroadcast = async (text) => {
  try {
    await axios.post(
      'https://api.line.me/v2/bot/message/broadcast',
      {
        messages: [
          {
            type: 'text',
            text
          }
        ]
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`
        }
      }
    );
  } catch (err) {
    console.error('LINE PUSH ERROR:', err.response?.data || err.message);
  }
};
function formatItems(items) {
  if (!items || items.length === 0) return '-';
  return items
    .map(i => `- ${i.name} (${i.weight} กก.)`)
    .join('\n');
}
// ─── Shared CSS ───────────────────────────────────────────────────────────────
const CSS = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --green: #06C755;
    --green-dark: #05a847;
    --red: #ff4d4f;
    --gray-bg: #f4f6f9;
    --card-bg: #ffffff;
    --border: #e8eaed;
    --text-main: #1a1a2e;
    --text-sub: #6b7280;
    --radius: 14px;
    --radius-sm: 8px;
    --shadow: 0 2px 12px rgba(0,0,0,0.07);
    --shadow-lg: 0 8px 32px rgba(0,0,0,0.12);
  }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    background: var(--gray-bg);
    color: var(--text-main);
    min-height: 100vh;
  }
    html, body {
  height: 100%;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

body.modal-open {
  overflow: hidden;
}
  .container { max-width: 640px; margin: 0 auto; padding: 16px; }
  .card {
    background: var(--card-bg);
    border-radius: var(--radius);
    border: 1px solid var(--border);
    box-shadow: var(--shadow);
  }
  .btn {
    display: inline-flex; align-items: center; gap: 6px;
    padding: 10px 18px;
    border: none; border-radius: var(--radius-sm);
    font-size: 14px; font-weight: 500;
    cursor: pointer; text-decoration: none;
    transition: opacity .15s, transform .1s;
  }
  .btn:active { transform: scale(0.97); }
  .btn:hover { opacity: 0.88; }
  .btn-green { background: var(--green); color: #fff; }
  .btn-red { background: var(--red); color: #fff; }
  .btn-ghost {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--text-sub);
  }
  .btn-icon {
    width: 36px; height: 36px; padding: 0;
    border-radius: 50%;
    display: inline-flex; align-items: center; justify-content: center;
  }
  input, textarea, select {
    width: 100%;
    padding: 10px 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    font-size: 15px;
    color: var(--text-main);
    background: var(--gray-bg);
    outline: none;
    transition: border-color .2s;
  }
  input:focus, textarea:focus, select:focus { border-color: var(--green); background: #fff; }
  label { font-size: 13px; font-weight: 500; color: var(--text-sub); margin-bottom: 6px; display: block; }
  .field { margin-bottom: 14px; }
  .badge {
    display: inline-block; padding: 3px 10px;
    border-radius: 20px; font-size: 12px; font-weight: 500;
  }
  .badge-pending { background: #fff8e6; color: #b45309; }
  .badge-done { background: #e6f9ef; color: #065f46; }
  .badge-cancel { background: #fee2e2; color: #991b1b; }
`;

// ─── Modal CSS ─────────────────────────────────────────────────────────────────
const MODAL_CSS = `
  .overlay {
    display: none; position: fixed; inset: 0;
    background: rgba(0,0,0,0.35); z-index: 100;
    align-items: flex-end; justify-content: center;
  }
  .overlay.show { display: flex; }
  .sheet {
    background: var(--card-bg);
    border-radius: 20px 20px 0 0;
    padding: 24px 20px 32px;
    width: 100%; max-width: 640px;
    box-shadow: var(--shadow-lg);
    animation: slideUp .25s ease;
      max-height: 85vh;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;

  }
  @keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
  .sheet-handle {
    width: 40px; height: 4px;
    background: var(--border);
    border-radius: 4px;
    margin: 0 auto 20px;
  }
  .sheet h3 { font-size: 18px; margin-bottom: 16px; }
`;

// ─── Navbar ────────────────────────────────────────────────────────────────────
const navbar = (title, back) => `
  <div style="background:#fff;border-bottom:1px solid var(--border);padding:12px 16px;display:flex;align-items:center;gap:12px;position:sticky;top:0;z-index:10;">
    ${back ? `<a href="${back}" style="font-size:20px;text-decoration:none;color:var(--text-main);">&#8592;</a>` : ''}
    <span style="font-size:17px;font-weight:600;">${title}</span>
  </div>
`;

// ═══════════════════════════════════════════════════════════════════════════════
// LOGIN
// ═══════════════════════════════════════════════════════════════════════════════
app.get('/', (req, res) => res.redirect(req.cookies.token ? '/home' : '/login'));

app.get('/login', (req, res) => {
  if (req.cookies.token) return res.redirect('/home');
  const redirectUri = encodeURIComponent(REDIRECT_URI);
  const loginUrl = `https://access.line.me/oauth2/v2.1/authorize?response_type=code&client_id=${CLIENT_ID}&redirect_uri=${redirectUri}&scope=profile%20openid&state=12345`;

  res.send(`<!DOCTYPE html><html><head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      <title>Login</title>
      <style>
        ${CSS}
        .login-wrap {
          min-height:100vh; display:flex; align-items:center; justify-content:center; padding:20px;
        }
        .login-card { padding:40px 28px; text-align:center; max-width:360px; width:100%; }
        .logo { font-size:48px; margin-bottom:12px; }
        .logo img{ width:100px; }
        .login-card h1 { font-size:24px; margin-bottom:6px; }
        .login-card p { color:var(--text-sub); margin-bottom:28px; }
        .btn-line { width:100%; justify-content:center; padding:14px; font-size:16px; border-radius:12px; }
        .line-icon { width:22px; height:22px; background:#fff; border-radius:4px; display:flex; align-items:center; justify-content:center; }
        .line-icon svg { width:16px; height:16px; }
      </style>
    </head><body>
      <div class="login-wrap">
        <div class="card login-card">
          <div class="logo"><img src="/src/MCF-logo.png" /></div>
          <h1>MyCoolFood</h1>
          <p>เข้าสู่ระบบเพื่อจัดการออเดอร์ของคุณ</p>
          <button class="btn btn-green btn-line" onclick="location.href='${loginUrl}'">
            <div class="line-icon">
              <svg viewBox="0 0 24 24" fill="#06C755"><path d="M12 2C6.48 2 2 5.92 2 10.72c0 2.8 1.56 5.3 4.03 6.94-.17.6-.64 2.17-.73 2.5-.12.4.15.4.3.3.13-.07 2.08-1.37 2.95-1.95.44.06.9.09 1.45.09 5.52 0 10-3.92 10-8.72C22 5.92 17.52 2 12 2z"/></svg>
            </div>
            เข้าสู่ระบบด้วย LINE
          </button>
        </div>
      </div>
    </body></html>`);
});
// ═══════════════════════════════════════════════════════════════════════════════
// CALLBACK
// ═══════════════════════════════════════════════════════════════════════════════
app.get('/callback', async (req, res) => {
  try {
    const code = req.query.code;
    if (!code) return res.send('No code provided');

    const tokenRes = await axios.post(
      'https://api.line.me/oauth2/v2.1/token',
      new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI, client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
    );
    const accessToken = tokenRes.data.access_token;
    const profileRes = await axios.get('https://api.line.me/v2/profile', { headers: { Authorization: `Bearer ${accessToken}` } });
    const { userId: lineUserId, displayName: name, pictureUrl } = profileRes.data;
    const customerName = null
    const address = null
    const phone = null
    const mapUrl = null
    let user = await User.findOne({ lineUserId });
    if (!user) user = await User.create({ lineUserId, name, pictureUrl, customerName, address, phone, mapUrl });
    else { user.name = name; user.pictureUrl = pictureUrl; await user.save(); }

    res.cookie('token', lineUserId, { httpOnly: true, secure: true, sameSite: 'None' });
    res.send(`<html><body><script>window.location.href='/home';</script></body></html>`);
  } catch (err) {
    console.error(err.response?.data || err.message);
    res.send('Login failed');
  }
});
// ═══════════════════════════════════════════════════════════════════════════════
// HOME
// ═══════════════════════════════════════════════════════════════════════════════
app.get('/home', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login');
  const user = await User.findOne({ lineUserId: token });
  if (!user) return res.redirect('/login');
  if (!user.customerName) return res.redirect('/profile');
  const orders = await Order.find({ lineUserId: token }).sort({ createdAt: -1 });
  const lastOrder = user.lastOrder || {};
  const statusBadge = (s) => ({
    pending: '<span class="badge badge-pending">รอดำเนินการ</span>',
    done: '<span class="badge badge-done">สำเร็จ</span>',
    cancel: '<span class="badge badge-cancel">ยกเลิก</span>',
  }[s] || '');
  const orderCards = orders.length === 0 ? `
      <div style="text-align:center;padding:48px 0;color:var(--text-sub);">
        <div style="font-size:48px;margin-bottom:12px;">📦</div>
        <p>ยังไม่มีออเดอร์</p>
        <p style="font-size:13px;">กดปุ่ม + เพื่อสร้างออเดอร์แรก</p>
      </div>` :
    orders.map(o => `
      <a href="/orders/${o._id}" style="text-decoration:none;display:block;">
        <div class="order-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              <div class="order-name">${o.createdAt ? moment(o.createdAt).tz('Asia/Bangkok').format('DD/MM/YYYY HH:mm') : ''}</div>
              <div class="order-meta">จำนวน: ${o.items.length} อย่าง${o.note ? ` · ${o.note.slice(0, 30)}${o.note.length > 30 ? '…' : ''}` : ''}</div>
            </div>
            <div style="text-align:right;flex-shrink:0;">
              ${statusBadge(o.status)}
              <div class="order-date">${new Date(o.createdAt).toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
            </div>
          </div>
        </div>
      </a>`).join('');

  res.send(`<!DOCTYPE html><html><head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      <title>Home</title>
      <style>
        ${CSS}
        ${MODAL_CSS}
        .profile-card { padding:20px; display:flex; align-items:center; gap:14px; margin-bottom:16px; }
        .profile-card .btn {flex-shrink: 0; white-space: nowrap;}
        .avatar { width:56px; height:56px; border-radius:50%; object-fit:cover; border:2px solid var(--border); }
        .profile-name { font-size:17px; font-weight:600; }
        .profile-id { font-size:12px; color:var(--text-sub); margin-top:2px; }
        .section-header { display:flex; justify-content:space-between; align-items:center; padding:0 4px; margin-bottom:10px; }
        .section-title { font-size:16px; font-weight:600; }
        .order-card {
          padding:14px 16px;
          border-bottom:1px solid var(--border);
          transition:background .15s;
        }
        .order-card:last-child { border-bottom:none; }
        a:hover .order-card { background:var(--gray-bg); }
        .order-name { font-size:15px; font-weight:500; color:var(--text-main); }
        .order-meta { font-size:13px; color:var(--text-sub); margin-top:3px; }
        .order-date { font-size:11px; color:var(--text-sub); margin-top:4px; }
        .orders-card { border-radius:var(--radius); border:1px solid var(--border); background:#fff; box-shadow:var(--shadow); overflow:hidden; }
        .fab {
          position:fixed; bottom:24px; right:24px;
          width:56px; height:56px; border-radius:50%;
          background:var(--green); color:#fff;
          font-size:28px; border:none; cursor:pointer;
          box-shadow:0 4px 16px rgba(6,199,85,0.4);
          display:flex; align-items:center; justify-content:center;
          transition:transform .15s;
        }
        .fab:active { transform:scale(0.94); }
      </style>
    </head><body>
      ${navbar('ออเดอร์ของฉัน')}
      <div class="container" style="padding-top:16px;padding-bottom:80px;">

        <div class="card profile-card" style="margin-bottom:16px;">
        <a href="/profile">
          <img src="${user.pictureUrl}" class="avatar" alt="avatar"/></a>
          <div style="flex:1;">
            <div class="profile-name">${user.name}</div>
          </div>
          <a href="/logout" class="btn btn-ghost" style="font-size:13px;padding:8px 14px;">ออกจากระบบ</a>
        </div>

        <div class="section-header">
          <span class="section-title">รายการออเดอร์ (${orders.length})</span>
        </div>

        <div class="orders-card">
          ${orderCards}
        </div>

      </div>

      <button class="fab" onclick="document.getElementById('createModal').classList.add('show')">+</button>

      <div class="overlay" id="createModal" onclick="if(event.target===this)this.classList.remove('show')">
        <div class="sheet">
          <div class="sheet-handle"></div>
          <h3>สร้างออเดอร์ใหม่</h3>
<form method="POST" action="/order">
  
  <div class="field">
    <label>ชื่อ-นามสกุล / บริษัท / ชื่อร้าน</label>
    <input name="customerName" value="${user.customerName || ''}" placeholder="เช่น สมชาย ใจดี / MyCoolFood Co." required/>
  </div>

  <div class="field">
    <label>ที่อยู่</label>
    <textarea name="address" rows="2" placeholder="ที่อยู่จัดส่ง" required>${user.address || ''}</textarea>
  </div>

  <div class="field">
    <label>เบอร์โทร</label>
    <input name="phone" placeholder="08xxxxxxxx" value="${user.phone || ''}" maxlength="10" required/>
  </div>

  <div class="field">
    <label>Google Maps</label>
    <input name="mapUrl" value="${user.mapUrl || ''}" placeholder="https://maps.google.com/..." />
  </div>

  <div class="field">
    <label>ขนส่ง</label>
    <select name="shipping">
      <option value="MYCOOLFOOD">My Coolfood</option>
      <option value="GRAB">Grab</option>
      <option value="LINEMAN">LINEMAN</option>
      <option value="LALAMOVE">LALAMOVE</option>
    </select>
  </div>

  <div class="field">
    <label>ชื่อร้านค้า</label>
    <select name="shopId" required>
      <option value="">-- เลือกร้านค้า --</option>
      <!-- loop จาก DB ทีหลัง -->
  <option value="shop1" ${lastOrder.shopId === 'shop1' ? 'selected' : ''}>ร้าน A</option>
  <option value="shop2" ${lastOrder.shopId === 'shop2' ? 'selected' : ''}>ร้าน B</option>
    </select>
  </div>
  <!-- ✅ สินค้าแบบ many -->
  <div class="field">
    <label>สินค้าที่ต้องการสั่งซื้อ</label>
    <div id="items"></div>
    <button type="button" class="btn btn-ghost" onclick="addItem()">+ เพิ่มสินค้า</button>
  </div>
  <div class="field">
    <label>เวลาที่ต้องการรับ</label>
    <select name="pickupPeriod" required>
      <option value="">-- เลือกช่วงเวลา --</option>
  <option value="DAY" ${lastOrder.pickupPeriod === 'DAY' ? 'selected' : ''}>กลางวัน</option>
  <option value="NIGHT" ${lastOrder.pickupPeriod === 'NIGHT' ? 'selected' : ''}>กลางคืน</option>
    </select>
  </div>


            <div class="field">
              <label>หมายเหตุ (ถ้ามี)</label>
              <textarea name="note" rows="2" placeholder="รายละเอียดเพิ่มเติม..."></textarea>
            </div>
  <div style="display:flex;gap:10px;margin-top:4px;">
    <button type="button" class="btn btn-ghost" style="flex:1;justify-content:center;" onclick="document.getElementById('createModal').classList.remove('show')">ยกเลิก</button>
    <button type="submit" class="btn btn-green" style="flex:2;justify-content:center;">สร้างออเดอร์</button>
  </div>

</form>        </div>
      </div>
    <script>
const modal = document.getElementById('createModal');

function openModal() {
  modal.classList.add('show');
  document.body.classList.add('modal-open');
}

function closeModal() {
  modal.classList.remove('show');
  document.body.classList.remove('modal-open');
}

function addItem() {
  const el = document.createElement('div');
  el.style.display = 'flex';
  el.style.gap = '8px';
  el.style.marginBottom = '8px';

  el.innerHTML = [
    '<select name="itemName[]" required style="flex:2;">',
    '<option value="">-- เลือกสินค้า --</option>',
    '<option value="ปลา">ปลา</option>',
    '<option value="หมึก">หมึก</option>',
    '<option value="ปู">ปู</option>',
    '</select>',

    '<input name="itemWeight[]" type="number" step="0.1" min="0.1" placeholder="kg" required style="flex:1;" />',

    '<button type="button" onclick="this.parentElement.remove()">❌</button>'
  ].join('');

  document.getElementById('items').appendChild(el);
}

// default 1 item
addItem();

</script></body></html>`);
});

app.get('/profile', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login');
  const user = await User.findOne({ lineUserId: token });

  res.send(`<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>โปรไฟล์</title>
      <style>
        ${CSS}
        ${MODAL_CSS}
                .profile-card { padding:20px; display:flex; align-items:center; gap:14px; margin-bottom:16px; }
        .profile-card .btn {flex-shrink: 0; white-space: nowrap;}
        .avatar { width:56px; height:56px; border-radius:50%; object-fit:cover; border:2px solid var(--border); }
        .profile-name { font-size:17px; font-weight:600; }
        .profile-id { font-size:12px; color:var(--text-sub); margin-top:2px; }
        .section-header { display:flex; justify-content:space-between; align-items:center; padding:0 4px; margin-bottom:10px; }
        .section-title { font-size:16px; font-weight:600; }
        .order-card {
          padding:14px 16px;
          border-bottom:1px solid var(--border);
          transition:background .15s;
        }
        .order-card:last-child { border-bottom:none; }
        a:hover .order-card { background:var(--gray-bg); }
        .order-name { font-size:15px; font-weight:500; color:var(--text-main); }
        .order-meta { font-size:13px; color:var(--text-sub); margin-top:3px; }
        .order-date { font-size:11px; color:var(--text-sub); margin-top:4px; }
        .orders-card { border-radius:var(--radius); border:1px solid var(--border); background:#fff; box-shadow:var(--shadow); overflow:hidden; }
        .fab {
          position:fixed; bottom:24px; right:24px;
          width:56px; height:56px; border-radius:50%;
          background:var(--green); color:#fff;
          font-size:28px; border:none; cursor:pointer;
          box-shadow:0 4px 16px rgba(6,199,85,0.4);
          display:flex; align-items:center; justify-content:center;
          transition:transform .15s;
        }
        .fab:active { transform:scale(0.94); }
        .red {color: red}
        </style>
  </head>
  <body>
          ${navbar('หน้าหลัก', '/home')}
    <div class="container" style="padding-top: 16px; padding-bottom: 80px">
      <div class="card profile-card" style="margin-bottom: 16px">
        <img src="${user.pictureUrl}" class="avatar" alt="avatar" />
        <div style="flex: 1">
          <div class="profile-name">${user.name}</div>
        </div>
        <a
          href="/logout"
          class="btn btn-ghost"
          style="font-size: 13px; padding: 8px 14px"
          >ออกจากระบบ</a
        >
      </div>

      <div class="orders-card">
        <div class="sheet">
                  <label class="red" style=" display: ${user?.customerName ? 'none' : 'inblock'}; ">*ท่านจะไม่สามารถสร้างออเดอร์ได้จนกว่าท่านจะตั้งค่าโปรไฟล์ก่อน</label>

          <h3>แก้ไขโปรไฟล์</h3>
          <form method="POST" action="/profile">
            <div class="field">
              <label>ชื่อ-นามสกุล / บริษัท / ชื่อร้าน</label>
              <input
                name="customerName"
                placeholder="เช่น สมชาย ใจดี / MyCoolFood Co."
                value="${user?.customerName || ''}"
                required
              />
            </div>

            <div class="field">
              <label>ที่อยู่</label>
              <textarea
                name="address"
                rows="2"
                placeholder="ที่อยู่จัดส่ง"
                required
              >${user?.address || ''}</textarea
              >
            </div>

            <div class="field">
              <label>เบอร์โทร</label>
              <input
                name="phone"
                placeholder="08xxxxxxxx"
                maxlength="10"
                value="${user?.phone || ''}"
                required
              />
            </div>

            <div class="field">
              <label>Google Maps</label>
              <input
                name="mapUrl"
                value="${user?.mapUrl || ''}"
                placeholder="https://maps.google.com/..."
              />
            </div>

            <div style="display: flex; gap: 10px; margin-top: 4px">
              <button
                type="submit"
                class="btn btn-green"
                style="flex: 2; justify-content: center"
              >
                บันทึก
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </body>
</html>
`)
})
// ═══════════════════════════════════════════════════════════════════════════════
// ORDER DETAIL
// ═══════════════════════════════════════════════════════════════════════════════
app.get('/orders/:id', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login');
  const order = await Order.findOne({ _id: req.params.id, lineUserId: token });
  if (!order) return res.redirect('/home');

  const statusOptions = [
    { val: 'pending', label: 'รอดำเนินการ' },
    { val: 'done', label: 'สำเร็จ' },
    { val: 'cancel', label: 'ยกเลิก' },
  ];

  const statusBadgeInline = (s) => ({
    pending: 'badge-pending',
    done: 'badge-done',
    cancel: 'badge-cancel',
  }[s] || 'badge-pending');

  res.send(`<!DOCTYPE html><html><head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      <title>รายละเอียดออเดอร์ ${token, ' ', order.lineUserId}</title>
      <style>
        ${CSS}
        ${MODAL_CSS}
        .detail-row { display:flex; justify-content:space-between; align-items:center; padding:13px 0; border-bottom:1px solid var(--border); }
        .detail-row:last-child { border-bottom:none; }
        .detail-label { font-size:13px; color:var(--text-sub); }
        .detail-value { font-size:14px; font-weight:500; text-align:right; max-width:60%; word-break:break-word; }
        .danger-zone { margin-top:24px; }
        .danger-zone h4 { font-size:13px; color:var(--text-sub); margin-bottom:10px; text-transform:uppercase; letter-spacing:.5px; }
      </style>
    </head><body>
      ${navbar('รายละเอียดออเดอร์', '/home')}
      <div class="container" style="padding-top:16px;padding-bottom:40px;">

<div class="card" style="padding:16px 20px;margin-bottom:16px;">

  <!-- header -->
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
    <div>
      <div style="font-size:16px;font-weight:600;">${order.customerName || '-'}</div>
      <div style="font-size:12px;color:var(--text-sub);margin-top:2px;">
        ${order.phone || '-'}
      </div>
    </div>
    <span class="badge ${statusBadgeInline(order.status)}">
      ${{ pending: 'รอดำเนินการ', done: 'สำเร็จ', cancel: 'ยกเลิก' }[order.status] || ''}
    </span>
  </div>

  <!-- address -->
  <div class="detail-row">
    <span class="detail-label">ที่อยู่</span>
    <span class="detail-value">${order.address || '-'}</span>
  </div>

  <!-- map -->
  ${order.mapUrl ? `
  <div class="detail-row">
    <span class="detail-label">แผนที่</span>
    <a href="${order.mapUrl}" target="_blank" class="detail-value" style="color:var(--green);text-decoration:underline;">
      เปิด Google Maps
    </a>
  </div>` : ''}

  <!-- shipping -->
  <div class="detail-row">
    <span class="detail-label">ขนส่ง</span>
    <span class="detail-value">${order.shipping || '-'}</span>
  </div>

  <!-- pickup -->
  <div class="detail-row">
    <span class="detail-label">ช่วงเวลา</span>
    <span class="detail-value">
      ${order.pickupPeriod === 'NIGHT' ? 'กลางคืน' : order.pickupPeriod === 'DAY' ? 'กลางวัน' : '-'}
    </span>
  </div>

  <!-- items -->
  <div style="margin-top:12px;">
    <div style="font-size:13px;color:var(--text-sub);margin-bottom:6px;">รายการสินค้า</div>

    ${(order.items && order.items.length > 0)
      ? order.items.map(i => `
        <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed var(--border);">
          <span>${i.name}</span>
          <span style="color:var(--text-sub);">${i.weight} kg</span>
        </div>
      `).join('')
      : `<div style="color:var(--text-sub);">-</div>`
    }
  </div>

  <!-- note -->
  <div class="detail-row" style="margin-top:12px;">
    <span class="detail-label">หมายเหตุ</span>
    <span class="detail-value" style="color:${order.note ? 'var(--text-main)' : 'var(--text-sub)'};">
      ${order.note || '—'}
    </span>
  </div>

  <!-- footer -->
  <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">

    <div class="detail-row">
      <span class="detail-label">วันที่สร้าง</span>
      <span class="detail-value">
        ${new Date(order.createdAt).toLocaleString('th-TH')}
      </span>
    </div>

    <div class="detail-row">
      <span class="detail-label">รหัสออเดอร์</span>
      <span class="detail-value" style="font-size:11px;font-family:monospace;color:var(--text-sub);">
        ${order._id}
      </span>
    </div>

  </div>

</div>

        <div class="danger-zone">
          <form method="POST" action="/orders/${order._id}/delete" onsubmit="return confirm('ลบออเดอร์นี้?')">
            <button type="submit" class="btn btn-red" style="width:100%;justify-content:center;">ลบออเดอร์</button>
          </form>
        </div>

      </div>

      <div class="overlay" id="editModal" onclick="if(event.target===this)this.classList.remove('show')">
        <div class="sheet">
          <div class="sheet-handle"></div>
          <h3>แก้ไขออเดอร์</h3>
          <form method="POST" action="/orders/${order._id}/edit">
            <div class="field">
              <label>ชื่อสินค้า</label>
              <input name="productName" value="${order.productName}" required/>
            </div>
            <div class="field">
              <label>จำนวน</label>
              <input name="quantity" type="number" min="1" value="${order.quantity}" required/>
            </div>
            <div class="field">
              <label>หมายเหตุ</label>
              <textarea name="note" rows="2">${order.note || ''}</textarea>
            </div>
            <div class="field">
              <label>สถานะ</label>
              <select name="status">
                ${statusOptions.map(s => `<option value="${s.val}"${order.status === s.val ? ' selected' : ''}>${s.label}</option>`).join('')}
              </select>
            </div>
            <div style="display:flex;gap:10px;margin-top:4px;">
              <button type="button" class="btn btn-ghost" style="flex:1;justify-content:center;" onclick="document.getElementById('editModal').classList.remove('show')">ยกเลิก</button>
              <button type="submit" class="btn btn-green" style="flex:2;justify-content:center;">บันทึก</button>
            </div>
          </form>
        </div>
      </div>
    </body></html>`);
});
// ═══════════════════════════════════════════════════════════════════════════════
// CREATE ORDER
// ═══════════════════════════════════════════════════════════════════════════════
app.post('/order', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login');


  const {
    customerName,
    address,
    phone,
    mapUrl,
    shipping,
    shopId,
    pickupPeriod,
    itemName,
    itemWeight,
    note
  } = req.body;

  let items = [];

  if (Array.isArray(itemName)) {
    items = itemName.map((name, i) => ({
      name,
      weight: Number(itemWeight[i] || 0)
    }));
  } else if (itemName) {
    items = [{
      name: itemName,
      weight: Number(itemWeight || 0)
    }];
  }

  const order = await Order.create({
    lineUserId: token,
    customerName,
    address,
    phone,
    mapUrl,
    shipping,
    shopId,
    pickupPeriod,
    items,
    note,
    status: 'pending',
    createdAt: new Date()
  });
  await User.findOneAndUpdate(
    { lineUserId: token },
    {
      lastOrder: {
        customerName,
        address,
        phone,
        mapUrl,
        shipping,
        shopId,
        pickupPeriod
      }
    }
  );

  await pushLineMessage(
    token,
    `📦 มีคำสั่งซื้อใหม่

👤 ${order.customerName}
📞 ${order.phone}

🛒 รายการสินค้า:
${formatItems(order.items)}

🚚 ขนส่ง: ${order.shipping}
📝 หมายเหตุ: ${order.note || '-'}

🕒 ${new Date(order.createdAt).toLocaleString('th-TH')}

👉 รอร้านค้ายืนยัน
${DEMO_PATH}${order._id}`
  );

  res.redirect('/home');
});
app.post('/profile', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login');


  const {
    customerName,
    address,
    phone,
    mapUrl,
  } = req.body;

  await User.findOneAndUpdate(
    { lineUserId: token },
    {
      customerName,
      address,
      phone,
      mapUrl,
    }
  );
  res.redirect('/home');
});
// ═══════════════════════════════════════════════════════════════════════════════
// EDIT ORDER
// ═══════════════════════════════════════════════════════════════════════════════
app.post('/orders/:id/edit', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login');
  const { productName, quantity, note, status } = req.body;
  await Order.findOneAndUpdate(
    { _id: req.params.id, lineUserId: token },
    { productName, quantity: Number(quantity), note: note || '', status }
  );
  res.redirect(`/orders/${req.params.id}`);
});
// ═══════════════════════════════════════════════════════════════════════════════
// DELETE ORDER
// ═══════════════════════════════════════════════════════════════════════════════
app.post('/orders/:id/delete', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.redirect('/login');
  await Order.findOneAndDelete({ _id: req.params.id, lineUserId: token });
  res.redirect('/home');
});
app.get('/detail', async (req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 });

  const statusBadge = (s) => ({
    pending: '<span class="badge badge-pending">รอดำเนินการ</span>',
    done: '<span class="badge badge-done">สำเร็จ</span>',
    cancel: '<span class="badge badge-cancel">ยกเลิก</span>',
  }[s] || '');

  const orderCards = orders.length === 0 ? `
    <div style="text-align:center;padding:48px 0;color:var(--text-sub);">
      <div style="font-size:48px;margin-bottom:12px;">📦</div>
      <p>ยังไม่มีออเดอร์</p>
    </div>` :
    orders.map(o => `
      <a href="/detail/orders/${o._id}" style="text-decoration:none;display:block;">
        <div class="order-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div>
              <div class="order-name">
                ${o.customerName || '-'}
              </div>
              <div class="order-meta">
                ${o.phone || '-'} · ${o.items?.length || 0} รายการ
              </div>
            </div>
            <div style="text-align:right;">
              ${statusBadge(o.status)}
              <div class="order-date">
                ${new Date(o.createdAt).toLocaleString('th-TH')}
              </div>
            </div>
          </div>
        </div>
      </a>
    `).join('');

  res.send(`<!DOCTYPE html><html><head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
    <title>Admin</title>
    <style>
      ${CSS}
      .order-card {
        padding:14px 16px;
        border-bottom:1px solid var(--border);
      }
      .order-card:last-child { border-bottom:none; }
      .order-name { font-size:15px; font-weight:500; }
      .order-meta { font-size:13px; color:var(--text-sub); margin-top:3px; }
      .order-date { font-size:11px; color:var(--text-sub); margin-top:4px; }
      .orders-card {
        border-radius:var(--radius);
        border:1px solid var(--border);
        background:#fff;
        box-shadow:var(--shadow);
        overflow:hidden;
      }
    </style>
  </head><body>
    ${navbar('Orders List')}
    <div class="container" style="padding-top:16px;">
      <div class="orders-card">
        ${orderCards}
      </div>
    </div>
  </body></html>`);
});
app.get('/detail/orders/:id', async (req, res) => {
  const token = req.cookies.token;
  const order = await Order.findById(req.params.id);
  if (!order) return res.redirect('/detail');

  const statusBadgeInline = (s) => ({
    pending: 'badge-pending',
    done: 'badge-done',
    cancel: 'badge-cancel',
  }[s] || 'badge-pending');
  const statusOptions = [
    { val: 'pending', label: 'รอดำเนินการ' },
    { val: 'done', label: 'สำเร็จ' },
    { val: 'cancel', label: 'ยกเลิก' },
  ];
  if (token == order.lineUserId) {
    res.send(`<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Login</title>
    <style>
      *,
      *::before,
      *::after {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      :root {
        --green: #06c755;
        --green-dark: #05a847;
        --red: #ff4d4f;
        --gray-bg: #f4f6f9;
        --card-bg: #ffffff;
        --border: #e8eaed;
        --text-main: #1a1a2e;
        --text-sub: #6b7280;
        --radius: 14px;
        --radius-sm: 8px;
        --shadow: 0 2px 12px rgba(0, 0, 0, 0.07);
        --shadow-lg: 0 8px 32px rgba(0, 0, 0, 0.12);
      }
      body {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: var(--gray-bg);
        color: var(--text-main);
        min-height: 100vh;
      }
      html,
      body {
        height: 100%;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
      }

      body.modal-open {
        overflow: hidden;
      }
      .container {
        max-width: 640px;
        margin: 0 auto;
        padding: 16px;
      }
      .card {
        background: var(--card-bg);
        border-radius: var(--radius);
        border: 1px solid var(--border);
        box-shadow: var(--shadow);
      }
      .btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 10px 18px;
        border: none;
        border-radius: var(--radius-sm);
        font-size: 14px;
        font-weight: 500;
        cursor: pointer;
        text-decoration: none;
        transition:
          opacity 0.15s,
          transform 0.1s;
      }
      .btn:active {
        transform: scale(0.97);
      }
      .btn:hover {
        opacity: 0.88;
      }
      .btn-green {
        background: var(--green);
        color: #fff;
      }
      .btn-red {
        background: var(--red);
        color: #fff;
      }
      .btn-ghost {
        background: transparent;
        border: 1px solid var(--border);
        color: var(--text-sub);
      }
      .btn-icon {
        width: 36px;
        height: 36px;
        padding: 0;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      input,
      textarea,
      select {
        width: 100%;
        padding: 10px 14px;
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        font-size: 15px;
        color: var(--text-main);
        background: var(--gray-bg);
        outline: none;
        transition: border-color 0.2s;
      }
      input:focus,
      textarea:focus,
      select:focus {
        border-color: var(--green);
        background: #fff;
      }
      label {
        font-size: 13px;
        font-weight: 500;
        color: var(--text-sub);
        margin-bottom: 6px;
        display: block;
      }
      .field {
        margin-bottom: 14px;
      }
      .badge {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: 500;
      }
      .badge-pending {
        background: #fff8e6;
        color: #b45309;
      }
      .badge-done {
        background: #e6f9ef;
        color: #065f46;
      }
      .badge-cancel {
        background: #fee2e2;
        color: #991b1b;
      }
      .login-wrap {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .login-card {
        padding: 40px 28px;
        text-align: center;
        max-width: 360px;
        width: 100%;
      }
      .login-card h1 {
        font-size: 24px;
        margin-bottom: 6px;
      }
      .login-card p {
        color: var(--text-sub);
        margin-bottom: 28px;
      }
    </style>
  </head>
  <body>
    <div class="login-wrap">
      <div class="card login-card">
        <h1>ร้านค้าได้รับออเดอร์ของคุณแล้ว</h1>
        <p>กรุณารอร้านค้ายืนยัน</p>
      </div>
    </div>
  </body>
</html>
`)
  } else {

    res.send(`<!DOCTYPE html><html><head>
      <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
      <title>รายละเอียดออเดอร์</title>
      <style>
        ${CSS}
        ${MODAL_CSS}
        .detail-row { display:flex; justify-content:space-between; align-items:center; padding:13px 0; border-bottom:1px solid var(--border); }
        .detail-row:last-child { border-bottom:none; }
        .detail-label { font-size:13px; color:var(--text-sub); }
        .detail-value { font-size:14px; font-weight:500; text-align:right; max-width:60%; word-break:break-word; }
        .danger-zone { margin-top:24px; }
        .danger-zone h4 { font-size:13px; color:var(--text-sub); margin-bottom:10px; text-transform:uppercase; letter-spacing:.5px; }
        .size {display:flex;}
        .size p {padding: 10px 10px;}
      </style>
    </head><body>
      ${navbar('รายละเอียดออเดอร์', '/detail')}
      <div class="container" style="padding-top:16px;padding-bottom:40px;">

<div class="card" style="padding:16px 20px;margin-bottom:16px;">

  <!-- header -->
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
    <div>
      <div style="font-size:16px;font-weight:600;">${order.customerName || '-'}</div>
      <div style="font-size:12px;color:var(--text-sub);margin-top:2px;">
        ${order.phone || '-'}
      </div>
    </div>
    <span class="badge ${statusBadgeInline(order.status)}">
      ${{ pending: 'รอดำเนินการ', done: 'สำเร็จ', cancel: 'ยกเลิก' }[order.status] || ''}
    </span>
  </div>

  <!-- address -->
  <div class="detail-row">
    <span class="detail-label">ที่อยู่</span>
    <span class="detail-value">${order.address || '-'}</span>
  </div>

  <!-- map -->
  ${order.mapUrl ? `
  <div class="detail-row">
    <span class="detail-label">แผนที่</span>
    <a href="${order.mapUrl}" target="_blank" class="detail-value" style="color:var(--green);text-decoration:underline;">
      เปิด Google Maps
    </a>
  </div>` : ''}

  <!-- shipping -->
  <div class="detail-row">
    <span class="detail-label">ขนส่ง</span>
    <span class="detail-value">${order.shipping || '-'}</span>
  </div>
${order?.dimension?.width && order?.dimension?.length && order?.dimension?.height ? `
  <div class="detail-row">
    <span class="detail-label">ขนาดพัสดุ (กว้างxยาวxสูง)</span>
    <span class="detail-value">
      ${order.dimension.width} x ${order.dimension.length} x ${order.dimension.height}
    </span>
  </div>
` : ''}

${order?.weight ? `
  <div class="detail-row">
    <span class="detail-label">น้ำหนัก</span>
    <span class="detail-value">${order.weight} กก.</span>
  </div>
` : ''}
  <!-- pickup -->
  <div class="detail-row">
    <span class="detail-label">ช่วงเวลา</span>
    <span class="detail-value">
      ${order.pickupPeriod === 'NIGHT' ? 'กลางคืน' : order.pickupPeriod === 'DAY' ? 'กลางวัน' : '-'}
    </span>
  </div>

  <!-- items -->
  <div style="margin-top:12px;">
    <div style="font-size:13px;color:var(--text-sub);margin-bottom:6px;">รายการสินค้า</div>

    ${(order.items && order.items.length > 0)
        ? order.items.map(i => `
        <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed var(--border);">
          <span>${i.name}</span>
          <span style="color:var(--text-sub);">${i.weight} kg</span>
        </div>
      `).join('')
        : `<div style="color:var(--text-sub);">-</div>`
      }
  </div>

  <!-- note -->
  <div class="detail-row" style="margin-top:12px;">
    <span class="detail-label">หมายเหตุ</span>
    <span class="detail-value" style="color:${order.note ? 'var(--text-main)' : 'var(--text-sub)'};">
      ${order.note || '—'}
    </span>
  </div>

  <!-- footer -->
  <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border);">

    <div class="detail-row">
      <span class="detail-label">วันที่สร้าง</span>
      <span class="detail-value">
        ${new Date(order.createdAt).toLocaleString('th-TH')}
      </span>
    </div>

    <div class="detail-row">
      <span class="detail-label">รหัสออเดอร์</span>
      <span class="detail-value" style="font-size:11px;font-family:monospace;color:var(--text-sub);">
        ${order._id}
      </span>
    </div>



  </div>

</div>

        <div class="danger-zone" style=" display: ${order.status !== 'pending' ? 'none' : 'inblock'}; ">
        <form method="POST" action="/detail/orders/${order._id}/done" style="flex:1;">
          <div class="field">
    <label>ขนาด</label>
    <div class="size">
    <input name="width"  placeholder="กว้าง" type="number" required/>
    <p>x</p>
    <input name="length"  placeholder="ยาว"  type="number" required/>
        <p>x</p>
    <input name="height"  placeholder="สูง"  type="number" required/>
    </div>
  </div>
          <div class="field">
    <label>น้ำหนัก</label>
    <input name="weight"  type="number"  placeholder="นำ้หนัก กก." required/>
  </div>
          <button class="btn btn-green" style="width:99%;">ยืนยัน</button>
        </form>

        <form method="POST" action="/detail/orders/${order._id}/cancel" style="flex:1;">
          <textarea name="reason" rows="2"></textarea>
          <button class="btn btn-red" style="width:99%;">ยกเลิก</button>
        </form>
        </div>
      </div>

      <div class="overlay" id="editModal" onclick="if(event.target===this)this.classList.remove('show')">
        <div class="sheet">
          <div class="sheet-handle"></div>
          <h3>แก้ไขออเดอร์</h3>
          <form method="POST" action="/orders/${order._id}/edit">
            <div class="field">
              <label>ชื่อสินค้า</label>
              <input name="productName" value="${order.productName}" required/>
            </div>
            <div class="field">
              <label>จำนวน</label>
              <input name="quantity" type="number" min="1" value="${order.quantity}" required/>
            </div>
            <div class="field">
              <label>หมายเหตุ</label>
              <textarea name="note" rows="2">${order.note || ''}</textarea>
            </div>
            <div class="field">
              <label>สถานะ</label>
              <select name="status">
                ${statusOptions.map(s => `<option value="${s.val}"${order.status === s.val ? ' selected' : ''}>${s.label}</option>`).join('')}
              </select>
            </div>
            <div style="display:flex;gap:10px;margin-top:4px;">
              <button type="button" class="btn btn-ghost" style="flex:1;justify-content:center;" onclick="document.getElementById('editModal').classList.remove('show')">ยกเลิก</button>
              <button type="submit" class="btn btn-green" style="flex:2;justify-content:center;">บันทึก</button>
            </div>
          </form>
        </div>
      </div>
    </body></html>`);
  }
});
app.post('/detail/orders/:id/done', async (req, res) => {
  console.log('======>', req.body)
  const { width, length, weight, height } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) return res.redirect('/detail');

  order.status = 'done';
  order.dimension = {
    width,
    length,
    height
  }
  order.weight = weight

  await order.save();

  await pushLineMessage(
    order.lineUserId,
    `✅ คำสั่งซื้อได้รับการยืนยันแล้ว

📦 ${order.customerName}

🛒 รายการสินค้า:
${formatItems(order.items)}

🚚 ขนส่ง: ${order.shipping}

🎉 ร้านค้ากำลังดำเนินการจัดส่ง
ขอบคุณที่ใช้บริการ 🙏`
  );

  res.redirect(`/detail/orders/${req.params.id}`);
});
app.post('/detail/orders/:id/cancel', async (req, res) => {

  const { reason } = req.body; // 👈 รับเหตุผลจาก form

  const order = await Order.findByIdAndUpdate(
    req.params.id,
    {
      status: 'cancel',
      cancelReason: reason || 'ไม่ระบุเหตุผล'
    },
    { new: true }
  );

  if (!order) return res.redirect('/detail');

  // 🔥 ส่ง LINE แจ้งลูกค้า
  await pushLineMessage(
    order.lineUserId,
    `❌ คำสั่งซื้อถูกยกเลิก

📦 ${order.customerName}

🛒 รายการสินค้า:
${formatItems(order.items)}

⚠️ เหตุผล: ${reason}

ขออภัยในความไม่สะดวก 🙏`
  );

  res.redirect(`/detail/orders/${req.params.id}`);
});
app.post('/admin/broadcast', async (req, res) => {
  await pushLineBroadcast(`Test BoardCast
    นี่คือ scam 
    กดลิ้งค์นี่สิ -> https://dev-frontyard.myexpress.ai/parcel`)
  res.send({ 'message': 'ok' })
});
// ═══════════════════════════════════════════════════════════════════════════════
// LOGOUT & MISC
// ═══════════════════════════════════════════════════════════════════════════════
app.get('/logout', (req, res) => { res.clearCookie('token'); res.redirect('/login'); });
app.get('/clear-cookie', (req, res) => { res.clearCookie('token'); res.send('Cookie cleared'); });

const mongoConfig = {
  protocol: process.env.MONGODB_PROTOCOL || 'mongodb',
  host: process.env.MONGODB_HOST || '127.0.0.1:27017',
  db: process.env.MONGODB_DATABASE_NAME || 'test',
  username: process.env.MONGODB_USERNAME,
  password: process.env.MONGODB_PASSWORD,
  options: process.env.MONGODB_OPTIONS || '',
};


async function startServer() {
  try {
    const authPart =
      mongoConfig.username && mongoConfig.password
        ? `${encodeURIComponent(mongoConfig.username)}:${encodeURIComponent(mongoConfig.password)}@`
        : '';

    const uri = `mongodb+srv://${authPart}${mongoConfig.host}/${mongoConfig.db}${mongoConfig.options}`;

    await mongoose.connect(uri);

    console.log('✅ MongoDB connected');
    console.log('🌐 URI:', uri.replace(/\/\/.*@/, '//***:***@')); // mask password

    app.listen(3000, () => {
      console.log('🚀 Server running on port 3000');
    });

  } catch (err) {
    console.error('❌ MongoDB connection error:', err);
    process.exit(1);
  }
}

startServer();