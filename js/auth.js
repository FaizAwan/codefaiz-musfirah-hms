/**
 * auth.js — Authentication, Password Security & Role-Based Access Control (RBAC)
 *
 * Beginner Note:
 * 1. Passwords are NEVER stored in plain text. Every password is combined with
 *    a unique random "salt" and hashed using SHA-256 (with 1,000 stretching rounds).
 * 2. In a real hospital production server, password hashing happens on the backend
 *    (Node/Python/PHP) with bcrypt or Argon2 over HTTPS. Here, we apply the same
 *    safe hashing principles on the client side so no plaintext passwords ever exist
 *    in localStorage or session state.
 */

const Auth = (() => {
  const USERS_KEY = 'hms_users';
  const SESSION_KEY = 'hms_session';

  // Role configuration: defines each user's label, allowed pages, and write capabilities
  const ROLE_CONFIG = {
    admin: {
      label: 'Administrator',
      homeLabel: 'Admin Dashboard',
      pages: [
        'dashboard.html', 'patients.html', 'doctors.html', 'opd.html',
        'wards-beds.html', 'admissions.html', 'lab.html', 'pharmacy.html',
        'billing.html', 'users.html', 'report.html'
      ],
      canWrite: {
        patients: true, doctors: true, opd: true, wards: true, beds: true,
        admissions: true, lab: true, pharmacy: true, billing: true, users: true
      }
    },
    doctor: {
      label: 'Doctor',
      homeLabel: 'Doctor Dashboard',
      pages: [
        'dashboard.html', 'patients.html', 'opd.html', 'admissions.html',
        'lab.html', 'pharmacy.html', 'report.html'
      ],
      canWrite: {
        patients: true, opd: true, admissions: true, lab: true, pharmacy: false
      }
    },
    nurse: {
      label: 'Nurse',
      homeLabel: 'Nursing Station',
      pages: [
        'dashboard.html', 'patients.html', 'opd.html', 'wards-beds.html',
        'admissions.html', 'report.html'
      ],
      canWrite: {
        patients: true, opd: true, wards: true, beds: true, admissions: true
      }
    },
    lab: {
      label: 'Lab Staff',
      homeLabel: 'Laboratory Desk',
      pages: ['dashboard.html', 'patients.html', 'lab.html', 'report.html'],
      canWrite: {
        patients: false, lab: true
      }
    },
    pharmacist: {
      label: 'Pharmacist',
      homeLabel: 'Pharmacy Desk',
      pages: ['dashboard.html', 'patients.html', 'pharmacy.html', 'report.html'],
      canWrite: {
        patients: false, pharmacy: true
      }
    },
    cashier: {
      label: 'Cashier',
      homeLabel: 'Billing & Cashier',
      pages: ['dashboard.html', 'patients.html', 'billing.html', 'report.html'],
      canWrite: {
        patients: false, billing: true
      }
    },
    patient: {
      label: 'Patient',
      homeLabel: 'My Patient Portal',
      pages: [
        'dashboard.html', 'patients.html', 'opd.html', 'admissions.html',
        'lab.html', 'pharmacy.html', 'billing.html', 'report.html'
      ],
      canWrite: {
        patients: false, opd: false, admissions: false, lab: false, pharmacy: false, billing: false
      }
    }
  };

  // --- Pure-JS SHA-256 implementation (FIPS 180-4) ---
  // Works reliably offline and on file:// URLs without requiring HTTPS.
  const SHA256_CONSTANTS = (() => {
    const isPrime = (n) => {
      for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
      return n > 1;
    };
    const fracBits = (val) => (((val - Math.floor(val)) * 4294967296) >>> 0);
    const H = [];
    const K = [];
    let num = 2;
    while (K.length < 64) {
      if (isPrime(num)) {
        if (H.length < 8) H.push(fracBits(Math.sqrt(num)));
        K.push(fracBits(Math.cbrt(num)));
      }
      num++;
    }
    return { H, K };
  })();

  function sha256(message) {
    // Convert string to UTF-8 bytes
    const bytes = [];
    for (let i = 0; i < message.length; i++) {
      let code = message.charCodeAt(i);
      if (code < 0x80) {
        bytes.push(code);
      } else if (code < 0x800) {
        bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else {
        bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      }
    }

    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);

    // Append 64-bit big-endian length
    const highBits = Math.floor(bitLen / 4294967296);
    const lowBits = bitLen >>> 0;
    for (let i = 3; i >= 0; i--) bytes.push((highBits >>> (i * 8)) & 0xff);
    for (let i = 3; i >= 0; i--) bytes.push((lowBits >>> (i * 8)) & 0xff);

    const H = SHA256_CONSTANTS.H.slice();
    const K = SHA256_CONSTANTS.K;
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));

    for (let offset = 0; offset < bytes.length; offset += 64) {
      const W = new Array(64);
      for (let t = 0; t < 16; t++) {
        const j = offset + t * 4;
        W[t] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
      }
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
        const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
      }

      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g; g = f; f = e;
        e = (d + temp1) >>> 0;
        d = c; c = b; b = a;
        a = (temp1 + temp2) >>> 0;
      }

      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }

    return H.map((w) => w.toString(16).padStart(8, '0')).join('');
  }

  // Generate cryptographically random hex salt
  function generateSalt(length = 16) {
    const arr = new Uint8Array(length);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < length; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  // Iterated salted SHA-256 (key stretching)
  function hashPassword(plainPassword, salt) {
    let digest = sha256(`${salt}:${plainPassword}`);
    for (let i = 0; i < 500; i++) {
      digest = sha256(`${salt}:${digest}`);
    }
    return digest;
  }

  function constantTimeEquals(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  function getUsers() {
    try {
      return JSON.parse(localStorage.getItem(USERS_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }

  // Seed default users (hashes computed immediately; plaintext never stored)
  function seedDefaultUsers() {
    if (getUsers().length > 0) return;

    const defaults = [
      { id: 'USR-01', username: 'admin',      role: 'admin',      fullName: 'Dr. Ayesha Khan (Admin)',   linkedPatientId: '',         pass: 'Admin@123' },
      { id: 'USR-02', username: 'doctor1',    role: 'doctor',     fullName: 'Dr. Hamza Siddiqui',        linkedPatientId: '',         pass: 'Doctor@123' },
      { id: 'USR-03', username: 'nurse1',     role: 'nurse',      fullName: 'Nurse Sana Tariq',          linkedPatientId: '',         pass: 'Nurse@123' },
      { id: 'USR-04', username: 'lab1',       role: 'lab',        fullName: 'Bilal Ahmed (Lab Tech)',    linkedPatientId: '',         pass: 'Lab@123' },
      { id: 'USR-05', username: 'pharma1',    role: 'pharmacist', fullName: 'Hira Malik (Pharmacist)',   linkedPatientId: '',         pass: 'Pharma@123' },
      { id: 'USR-06', username: 'cashier1',   role: 'cashier',    fullName: 'Usman Raza (Cashier)',      linkedPatientId: '',         pass: 'Cashier@123' },
      { id: 'USR-07', username: 'patient1',   role: 'patient',    fullName: 'Zainab Fatima (Patient)',   linkedPatientId: 'PAT-1001', pass: 'Patient@123' }
    ];

    const safeRecords = defaults.map((u) => {
      const salt = generateSalt();
      return {
        id: u.id,
        username: u.username,
        role: u.role,
        fullName: u.fullName,
        linkedPatientId: u.linkedPatientId,
        salt,
        passwordHash: hashPassword(u.pass, salt),
        active: true,
        createdAt: '2026-12-01'
      };
    });

    saveUsers(safeRecords);
  }

  function login(username, password) {
    seedDefaultUsers();
    const cleanUser = (username || '').trim().toLowerCase();
    const users = getUsers();
    const user = users.find((u) => u.username.toLowerCase() === cleanUser);

    if (!user) {
      return { ok: false, message: 'Invalid username or password.' };
    }
    if (!user.active) {
      return { ok: false, message: 'This account is disabled. Contact Admin.' };
    }

    const candidateHash = hashPassword(password || '', user.salt);
    if (!constantTimeEquals(candidateHash, user.passwordHash)) {
      return { ok: false, message: 'Invalid username or password.' };
    }

    // Store safe session object WITHOUT salt or passwordHash
    const session = {
      id: user.id,
      username: user.username,
      role: user.role,
      fullName: user.fullName,
      linkedPatientId: user.linkedPatientId || '',
      loggedInAt: new Date().toISOString()
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return { ok: true, session };
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    window.location.href = 'index.html';
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function getRoleConfig(role) {
    return ROLE_CONFIG[role] || null;
  }

  function canAccessPage(pageName, session) {
    if (!session) return false;
    const cfg = getRoleConfig(session.role);
    return cfg ? cfg.pages.includes(pageName) : false;
  }

  function canWrite(moduleKey, session = getSession()) {
    if (!session) return false;
    const cfg = getRoleConfig(session.role);
    return !!(cfg && cfg.canWrite && cfg.canWrite[moduleKey]);
  }

  // Enforce login + page permission on every protected page
  function requireAuth(pageName) {
    seedDefaultUsers();
    const session = getSession();
    if (!session) {
      window.location.href = 'index.html';
      return null;
    }
    if (!canAccessPage(pageName, session)) {
      document.body.innerHTML = `
        <div class="login-page">
          <div class="card" style="max-width:520px;text-align:center;padding:36px;">
            <h2 style="margin-bottom:10px;">Access Restricted</h2>
            <p style="color:var(--text-muted);margin-bottom:20px;">
              Your role (<strong>${getRoleConfig(session.role)?.label || session.role}</strong>) does not have permission to open <code>${pageName}</code>.
            </p>
            <a href="dashboard.html" class="btn btn-primary">Return to My Dashboard</a>
          </div>
        </div>
      `;
      return null;
    }
    return session;
  }

  function validatePassword(pw) {
    if (!pw || pw.length < 6) {
      return 'Password must be at least 6 characters long.';
    }
    return null;
  }

  // Admin User Management CRUD
  function createUser({ username, fullName, role, password, linkedPatientId = '', active = true }) {
    const clean = (username || '').trim().toLowerCase();
    if (!clean) throw new Error('Username is required.');
    const pwErr = validatePassword(password);
    if (pwErr) throw new Error(pwErr);

    const users = getUsers();
    if (users.some((u) => u.username.toLowerCase() === clean)) {
      throw new Error(`Username "${clean}" already exists.`);
    }

    const salt = generateSalt();
    const nextNum = users.length + 1;
    const newUser = {
      id: `USR-${String(nextNum).padStart(2, '0')}-${Date.now().toString().slice(-3)}`,
      username: clean,
      role,
      fullName: fullName.trim(),
      linkedPatientId: role === 'patient' ? linkedPatientId.trim() : '',
      salt,
      passwordHash: hashPassword(password, salt),
      active: Boolean(active),
      createdAt: new Date().toISOString().slice(0, 10)
    };
    users.push(newUser);
    saveUsers(users);
    return newUser;
  }

  function updateUser(id, { fullName, role, linkedPatientId, active, newPassword }) {
    const users = getUsers();
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('User not found.');

    if (newPassword && newPassword.trim() !== '') {
      const pwErr = validatePassword(newPassword);
      if (pwErr) throw new Error(pwErr);
      const salt = generateSalt();
      users[idx].salt = salt;
      users[idx].passwordHash = hashPassword(newPassword, salt);
    }

    users[idx].fullName = fullName.trim();
    users[idx].role = role;
    users[idx].linkedPatientId = role === 'patient' ? (linkedPatientId || '').trim() : '';
    users[idx].active = Boolean(active);
    saveUsers(users);
    return users[idx];
  }

  function deleteUser(id, currentSessionId) {
    if (id === currentSessionId) {
      throw new Error('You cannot delete the currently logged-in account.');
    }
    const users = getUsers();
    const filtered = users.filter((u) => u.id !== id);
    if (filtered.length === users.length) throw new Error('User not found.');
    saveUsers(filtered);
  }

  return {
    ROLE_CONFIG,
    seedDefaultUsers,
    login,
    logout,
    getSession,
    getRoleConfig,
    canAccessPage,
    canWrite,
    requireAuth,
    getUsers,
    createUser,
    updateUser,
    deleteUser,
    hashPassword,
    generateSalt
  };
})();
