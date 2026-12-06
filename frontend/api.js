const API_URL = location.port === "5500" ? "http://127.0.0.1:8000/api" : "/api";
const TOKEN_KEY = "kommunal-token";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const api = {
  get token() {
    return localStorage.getItem(TOKEN_KEY);
  },

  set token(value) {
    if (value) localStorage.setItem(TOKEN_KEY, value);
    else localStorage.removeItem(TOKEN_KEY);
  },

  async request(path, { method = "GET", json, form } = {}) {
    const headers = {};
    let body;
    if (json !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(json);
    }
    if (form) body = form instanceof FormData ? form : new URLSearchParams(form);
    if (this.token) headers.Authorization = `Bearer ${this.token}`;

    let response;
    try {
      response = await fetch(API_URL + path, { method, headers, body });
    } catch {
      throw new ApiError(0, "Server bilan aloqa yo'q. Backend ishga tushganini tekshiring.");
    }

    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(response.status, readError(data));
    return data;
  },

  register: (username, password) => api.request("/auth/register", { method: "POST", json: { username, password } }),
  login: (username, password) => api.request("/auth/login", { method: "POST", form: { username, password } }),
  me: () => api.request("/auth/me"),
  tariffs: () => api.request("/tariffs"),
  setTariff: (type, price) => api.request(`/tariffs/${type}`, { method: "PUT", json: { price } }),
  readings: (type) => api.request(`/readings?type=${type}`),
  addReading: (type, value, date) => api.request("/readings", { method: "POST", json: { type, value, date } }),
  scanPhoto: (file) => {
    const form = new FormData();
    form.append("photo", file);
    return api.request("/readings/scan", { method: "POST", form });
  },
  editReading: (id, type, value, date) => api.request(`/readings/${id}`, { method: "PUT", json: { type, value, date } }),
  deleteReading: (id) => api.request(`/readings/${id}`, { method: "DELETE" }),
  monthly: (type, months = 12) => api.request(`/stats/monthly?type=${type}&months=${months}`),
  forecast: (type) => api.request(`/stats/forecast?type=${type}`),
};

const FIELD_NAMES = { username: "Login", password: "Parol", value: "Ko'rsatkich", price: "Narx", date: "Sana" };

function readError(data) {
  if (!data) return "Nimadir xato ketdi. Qaytadan urinib ko'ring.";
  if (typeof data.detail === "string") return data.detail;
  if (Array.isArray(data.detail) && data.detail.length) {
    const first = data.detail[0];
    const field = FIELD_NAMES[first.loc?.at(-1)] || "Maydon";
    if (first.type === "string_too_short") return `${field} juda qisqa.`;
    if (first.type === "string_pattern_mismatch") return `${field}da faqat lotin harflari, raqam va _ bo'lsin.`;
    if (first.type?.startsWith("greater_than")) return `${field} 0 dan katta bo'lsin.`;
    return `${field} noto'g'ri kiritilgan.`;
  }
  return "Nimadir xato ketdi. Qaytadan urinib ko'ring.";
}
