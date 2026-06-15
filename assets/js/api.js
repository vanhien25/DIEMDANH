/**
 * api.js - Centralized API client
 */

// Dùng cùng origin với server (Express phục vụ cả frontend lẫn API)
const API_BASE = '/api';

// ---- Token Management ----
// Use sessionStorage so each browser tab holds its own independent session.
// This prevents the "account switching" bug that occurs when multiple roles
// log in on separate tabs of the same browser (localStorage is shared across tabs).
const Auth = {
  getToken: () => sessionStorage.getItem("access_token"),
  getRefresh: () => sessionStorage.getItem("refresh_token"),
  getUser: () => JSON.parse(sessionStorage.getItem("user") || "null"),
  setTokens: (a, r) => {
    sessionStorage.setItem("access_token", a);
    sessionStorage.setItem("refresh_token", r);
  },
  setUser: (u) => sessionStorage.setItem("user", JSON.stringify(u)),
  clear: () => {
    sessionStorage.removeItem("access_token");
    sessionStorage.removeItem("refresh_token");
    sessionStorage.removeItem("user");
  },
  isLoggedIn: () => !!sessionStorage.getItem("access_token"),
  role: () => Auth.getUser()?.role,
};

// ---- HTTP Client ----
async function http(method, endpoint, body = null, retry = true) {
  const headers = { "Content-Type": "application/json" };
  const token = Auth.getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const opts = { method, headers };
  if (body && method !== "GET") opts.body = JSON.stringify(body);

  const url = endpoint.startsWith("http") ? endpoint : `${API_BASE}${endpoint}`;
  const res = await fetch(url, opts);

  if (res.status === 401 && retry) {
    const refreshed = await tryRefresh();
    if (refreshed) return http(method, endpoint, body, false);
    Auth.clear();
    window.location.href = "/login.html";
    return;
  }

  const data = await res
    .json()
    .catch(() => ({ success: false, message: "Network error" }));
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
}

async function tryRefresh() {
  const rt = Auth.getRefresh();
  if (!rt) return false;
  try {
    const res = await fetch(`${API_BASE}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: rt }),
    });
    const data = await res.json();
    if (data.success) {
      Auth.setTokens(data.data.accessToken, data.data.refreshToken);
      return true;
    }
  } catch {}
  return false;
}

const API = {
  get: (url) => http("GET", url),
  post: (url, body) => http("POST", url, body),
  put: (url, body) => http("PUT", url, body),
  delete: (url) => http("DELETE", url),

  // Auth
  login: (data) => API.post("/auth/login", data),
  changePassword: (data) => API.post("/auth/change-password", data),
  getMe: () => API.get("/auth/me"),

  // Users
  getUsers: (p) => API.get(`/users?${new URLSearchParams(p)}`),
  createUser: (d) => API.post("/users", d),
  updateUser: (id, d) => API.put(`/users/${id}`, d),
  deleteUser: (id) => API.delete(`/users/${id}`),
  resetPassword: (id, d) => API.post(`/users/${id}/reset-password`, d),

  // Teachers
  getTeachers: (p) => API.get(`/teachers?${new URLSearchParams(p || {})}`),
  getTeacher: (id) => API.get(`/teachers/${id}`),
  createTeacher: (d) => API.post("/teachers", d),
  updateTeacher: (id, d) => API.put(`/teachers/${id}`, d),
  deleteTeacher: (id) => API.delete(`/teachers/${id}`),
  getMyTeacher: () => API.get("/teachers/me"),

  // Students
  getStudents: (p) => API.get(`/students?${new URLSearchParams(p || {})}`),
  getStudent: (id) => API.get(`/students/${id}`),
  createStudent: (d) => API.post("/students", d),
  updateStudent: (id, d) => API.put(`/students/${id}`, d),
  deleteStudent: (id) => API.delete(`/students/${id}`),
  getStudentClasses: (id) => API.get(`/students/${id}/classes`),
  getMyStudent: () => API.get("/students/me"),
  updateMyStudent: (d) => API.put("/students/me", d),

  // Classes
  getClasses: (p) => API.get(`/classes?${new URLSearchParams(p || {})}`),
  getClass: (id) => API.get(`/classes/${id}`),
  createClass: (d) => API.post("/classes", d),
  updateClass: (id, d) => API.put(`/classes/${id}`, d),
  deleteClass: (id) => API.delete(`/classes/${id}`),
  getClassStudents: (id) => API.get(`/classes/${id}/students`),
  addClassStudents: (id, d) => API.post(`/classes/${id}/students`, d),
  removeClassStudent: (id, sid) => API.delete(`/classes/${id}/students/${sid}`),
  joinClass: (joinCode) => API.post('/classes/join', { joinCode }),
  regenerateJoinCode: (id) => API.post(`/classes/${id}/regenerate-join-code`, {}),

  // Sessions
  getSessions: (p) => API.get(`/sessions?${new URLSearchParams(p || {})}`),
  getSession: (id) => API.get(`/sessions/${id}`),
  createSession: (d) => API.post("/sessions", d),
  updateSession: (id, d) => API.put(`/sessions/${id}`, d),
  deleteSession: (id) => API.delete(`/sessions/${id}`),
  getSessionQR: (id) => API.get(`/sessions/${id}/qr`),
  refreshQR: (id) => API.post(`/sessions/${id}/qr/refresh`, {}),
  getSessionAttendance: (id) => API.get(`/sessions/${id}/attendance`),

  // Attendance
  scanQR: (payload) => API.post("/attendance/scan", { qrPayload: payload }),
  manualAttend: (code) => API.post("/attendance/manual", { manualCode: code }),
  getAttendances: (p) => API.get(`/attendance?${new URLSearchParams(p || {})}`),
  updateAttendance: (id, d) => API.put(`/attendance/${id}`, d),
  getMyAttendance: () => API.get("/attendance/my"),

  // Stats
  getDashboard: () => API.get("/stats/dashboard"),
  getTeacherStats: () => API.get("/stats/teacher"),
  getStudentStats: () => API.get("/stats/student-dashboard"),
  getClassStats: (id) => API.get(`/stats/class/${id}`),
  getStudentStats2: (id) => API.get(`/stats/student/${id}`),

  // Blockchain
  getBlockchainStatus: () => API.get("/blockchain/status"),
  getBlockchainRecords: (p) =>
    API.get(`/blockchain/records?${new URLSearchParams(p || {})}`),
  verifyTx: (hash) => API.get(`/blockchain/verify/${hash}`),
  queryOnChain: (sc, sid) => API.get(`/blockchain/attendance/${sc}/${sid}`),
  retryBlockchain: (recordId) => API.post(`/blockchain/retry/${recordId}`, {}),

  // Export
  exportExcel: (classId) =>
    `${API_BASE}/export/excel/class/${classId}?token=${Auth.getToken()}`,
  exportPDF: (classId) =>
    `${API_BASE}/export/pdf/class/${classId}?token=${Auth.getToken()}`,

  // Academic Config (Khoa / Nganh / Mon)
  getConfig: () => API.get('/config'),
  addDepartment: (name) => API.post('/config/departments', { name }),
  deleteDepartment: (name) => API.delete(`/config/departments`),
  addMajor: (name) => API.post('/config/majors', { name }),
  deleteMajor: (name) => API.delete(`/config/majors`),
  addSubject: (name) => API.post('/config/subjects', { name }),
  deleteSubject: (name) => API.delete(`/config/subjects`),
  removeConfigItem: (type, name) => http('DELETE', `/config/${type}`, { name }),
};

// ---- Toast Notifications ----
function showToast(message, type = "info", duration = 4000) {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    document.body.appendChild(container);
  }

  const icons = { success: "✅", error: "❌", warning: "⚠️", info: "ℹ️" };
  const toast = document.createElement("div");
  toast.className = `toast-item ${type}`;
  toast.innerHTML = `<span>${icons[type] || "ℹ️"}</span><span>${message}</span>`;
  toast.onclick = () => toast.remove();
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ---- Utility Functions ----
function formatDate(d) {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
function formatDateTime(d) {
  if (!d) return "-";
  return new Date(d).toLocaleString("vi-VN");
}
function formatTime(t) {
  if (!t) return "-";
  return t.slice(0, 5);
}
function rateClass(rate) {
  if (rate >= 80) return "rate-good";
  if (rate >= 60) return "rate-warning";
  return "rate-danger";
}
function progressClass(rate) {
  if (rate >= 80) return "good";
  if (rate >= 60) return "warning";
  return "danger";
}
function roleBadge(role) {
  const map = { admin: "primary", teacher: "secondary", student: "info" };
  const label = { admin: "Admin", teacher: "Giang vien", student: "Sinh vien" };
  return `<span class="badge-custom ${map[role] || "info"}">${label[role] || role}</span>`;
}
function statusBadge(status) {
  const map = {
    active: "success",
    inactive: "danger",
    present: "success",
    absent: "danger",
    late: "warning",
    excused: "info",
    confirmed: "success",
    failed: "danger",
    pending: "warning",
  };
  const label = {
    active: "Hoat dong",
    inactive: "Khoa",
    present: "Co mat",
    absent: "Vang",
    late: "Tre",
    excused: "Phep",
    confirmed: "Xac nhan",
    failed: "Loi",
    pending: "Cho xu ly",
  };
  return `<span class="badge-custom ${map[status] || "info"}">${label[status] || status}</span>`;
}

// ---- Auth Guard ----
function requireAuth(roles = []) {
  if (!Auth.isLoggedIn()) {
    window.location.href = "/login.html";
    return false;
  }
  const role = Auth.role();
  if (roles.length && !roles.includes(role)) {
    // Redirect to the correct dashboard for the actual logged-in role
    // instead of /login.html (which would auto-redirect back to that dashboard anyway,
    // causing the "account switching" bug when multiple roles share a browser)
    const dashboards = {
      admin: '/admin/dashboard.html',
      teacher: '/teacher/dashboard.html',
      student: '/student/dashboard.html',
    };
    window.location.href = dashboards[role] || '/login.html';
    return false;
  }
  return true;
}

// ---- Confirm Dialog ----
async function confirmDialog(msg) {
  return new Promise((resolve) => {
    if (confirm(msg)) resolve(true);
    else resolve(false);
  });
}

// ---- Pagination ----
function renderPagination(total, page, limit, onPage) {
  const totalPages = Math.ceil(total / limit);
  if (totalPages <= 1) return "";
  let html = '<nav><ul class="pagination pagination-sm mb-0">';
  for (let i = 1; i <= totalPages; i++) {
    html += `<li class="page-item ${i === page ? "active" : ""}">
      <button class="page-link" onclick="(${onPage})(${i})">${i}</button></li>`;
  }
  html += "</ul></nav>";
  return html;
}
