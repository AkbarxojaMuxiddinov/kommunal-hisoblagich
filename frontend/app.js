const UNITS = { gas: "m³", electricity: "kVt·soat" };
const FRACTION_DIGITS = { gas: 2, electricity: 1 };
const INTEGER_DIGITS = 6;
const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];

const state = { type: "gas", mode: "login", readings: [], stats: [], tariffs: [] };

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const numberFormat = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 });
const formatNumber = (value) => numberFormat.format(value);
const formatShortMoney = (value) => (value >= 1000 ? `${formatNumber(Math.round(value / 1000))} ming` : formatMoney(value));
const formatMoney = (value) => `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} so'm`;

function formatDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day}-${MONTHS[month - 1]}, ${year}`;
}

function today() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

let toastTimer;
function toast(message) {
  const box = $("#toast");
  box.textContent = message;
  box.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("show"), 2600);
}

function showError(form, message) {
  const box = $(".error", form);
  box.textContent = message || "";
  box.hidden = !message;
}

function renderMeter(meter, value, fractionDigits) {
  const fixed = Math.max(0, value).toFixed(fractionDigits);
  const [whole, fraction = ""] = fixed.split(".");
  const digits = whole.padStart(INTEGER_DIGITS, "0").slice(-Math.max(INTEGER_DIGITS, whole.length)) + fraction;
  const shape = `${digits.length}:${fractionDigits}`;

  if (meter.dataset.shape !== shape) {
    meter.dataset.shape = shape;
    meter.innerHTML = "";
    [...digits].forEach((_, index) => {
      const isFraction = index >= digits.length - fractionDigits;
      if (isFraction && index === digits.length - fractionDigits) {
        meter.insertAdjacentHTML("beforeend", '<span class="meter-dot">,</span>');
      }
      const wheel = document.createElement("span");
      wheel.className = isFraction ? "wheel fraction" : "wheel";
      wheel.innerHTML = `<span class="wheel-strip">${"0123456789".split("").map((d) => `<span>${d}</span>`).join("")}</span>`;
      meter.append(wheel);
    });
  }

  requestAnimationFrame(() => {
    $$(".wheel-strip", meter).forEach((strip, index) => strip.style.setProperty("--digit", digits[index]));
  });
}

function renderCurrent() {
  const latest = state.readings[0];
  const unit = UNITS[state.type];
  const meter = $("#meter");

  renderMeter(meter, latest ? latest.value : 0, FRACTION_DIGITS[state.type]);
  meter.setAttribute("aria-label", latest ? `Hisoblagichda ${formatNumber(latest.value)} ${unit}` : "Hali ko'rsatkich yo'q");

  const meta = $("#current-meta");
  if (!latest) {
    meta.textContent = "Hisoblagichdagi sonni birinchi marta kiriting — keyingi safardan boshlab sarf hisoblanadi.";
  } else if (latest.consumption === null) {
    meta.innerHTML = `${formatDate(latest.date)} holatiga. Keyingi ko'rsatkichdan so'ng sarf chiqadi.`;
  } else {
    meta.innerHTML = `${formatDate(latest.date)} holatiga. Oldingisidan beri <b>${formatNumber(latest.consumption)} ${unit}</b> sarflandi.`;
  }

  const valueInput = $('#reading-form [name="value"]');
  valueInput.min = latest ? latest.value : 0;
}

function renderChart() {
  const chart = $("#chart");
  const unit = UNITS[state.type];
  const stats = state.stats;

  if (!stats.length) {
    chart.innerHTML = '<p class="empty">Kamida ikki oy ko\'rsatkich kiritilgach, shu yerda har oyning sarfi ko\'rinadi.</p>';
    return;
  }

  const width = 640;
  const height = 260;
  const top = 30;
  const bottom = stats.some((s) => s.cost !== null) ? 50 : 30;
  const plotHeight = height - top - bottom;
  const slot = width / Math.max(stats.length, 6);
  const barWidth = Math.min(56, slot * 0.62);
  const highest = Math.max(...stats.map((s) => s.consumption), 1);

  const bars = stats.map((s, index) => {
    const barHeight = Math.max(2, (s.consumption / highest) * plotHeight);
    const x = index * slot + (slot - barWidth) / 2;
    const y = top + plotHeight - barHeight;
    const center = x + barWidth / 2;
    const [year, month] = s.month.split("-").map(Number);
    const latest = index === stats.length - 1 ? " latest" : "";
    const cost = s.cost === null ? "" : `<text class="cost" x="${center}" y="${height - 4}" text-anchor="middle">${formatShortMoney(s.cost)}</text>`;
    return `
      <g>
        <title>${MONTHS[month - 1]} ${year}: ${formatNumber(s.consumption)} ${unit}${s.cost === null ? "" : `, ${formatMoney(s.cost)}`}</title>
        <rect class="bar${latest}" x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="6"></rect>
        <text class="value" x="${center}" y="${y - 8}" text-anchor="middle">${formatNumber(s.consumption)}</text>
        <text class="label" x="${center}" y="${top + plotHeight + 18}" text-anchor="middle">${MONTHS[month - 1]}</text>
        ${cost}
      </g>`;
  });

  chart.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Oylar bo'yicha sarf, ${unit}">
      <line class="base" x1="0" x2="${width}" y1="${top + plotHeight}" y2="${top + plotHeight}"></line>
      ${bars.join("")}
    </svg>`;
}

function renderRows() {
  const list = $("#rows");
  const unit = UNITS[state.type];

  if (!state.readings.length) {
    list.innerHTML = '<li class="empty">Hali hech narsa kiritilmagan.</li>';
    return;
  }

  list.innerHTML = state.readings
    .map((r) => {
      const used = r.consumption === null
        ? '<span class="used none">birinchi</span>'
        : `<span class="used">+${formatNumber(r.consumption)} ${unit}</span>`;
      return `
        <li>
          <time datetime="${r.date}">${formatDate(r.date)}</time>
          <span class="value">${formatNumber(r.value)}</span>
          ${used}
          <button type="button" data-delete="${r.id}" aria-label="${formatDate(r.date)} dagi ko'rsatkichni o'chirish">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>
          </button>
        </li>`;
    })
    .join("");
}

function renderTariff() {
  const tariff = state.tariffs.find((t) => t.type === state.type);
  $("#tariff-price").value = tariff ? tariff.price : "";
  $("#tariff-hint").hidden = Boolean(tariff);
  $$("[data-unit]").forEach((el) => (el.textContent = UNITS[state.type]));
}

function renderAll() {
  document.body.dataset.type = state.type;
  $$(".types button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === state.type)));
  renderCurrent();
  renderTariff();
  renderChart();
  renderRows();
}

async function loadData() {
  const [readings, stats, tariffs] = await Promise.all([
    api.readings(state.type),
    api.monthly(state.type),
    api.tariffs(),
  ]);
  Object.assign(state, { readings, stats, tariffs });
  renderAll();
}

async function run(action) {
  try {
    return await action();
  } catch (error) {
    if (error.status === 401) {
      api.token = null;
      showAuth();
      return;
    }
    toast(error.message);
  }
}

function showAuth() {
  $("#app").hidden = true;
  $("#auth").hidden = false;
  renderMeter($("[data-demo]"), 12450.75, 2);
  $('#auth-form [name="username"]').focus();
}

async function showApp() {
  const user = await api.me();
  $("#username").textContent = user.username;
  $("#auth").hidden = true;
  $("#app").hidden = false;
  $('#reading-form [name="date"]').value = today();
  $('#reading-form [name="date"]').max = today();
  await loadData();
}

function setAuthMode(mode) {
  state.mode = mode;
  const form = $("#auth-form");
  $$(".switch button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mode === mode)));
  $('[type="submit"]', form).textContent = mode === "login" ? "Kirish" : "Ro'yxatdan o'tish";
  $('[name="password"]', form).autocomplete = mode === "login" ? "current-password" : "new-password";
  showError(form, "");
}

$$(".switch button").forEach((button) => button.addEventListener("click", () => setAuthMode(button.dataset.mode)));

$("#auth-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const username = form.username.value.trim();
  const password = form.password.value;
  const submit = $('[type="submit"]', form);

  if (username.length < 3) return showError(form, "Login kamida 3 ta belgi bo'lsin.");
  if (password.length < 8) return showError(form, "Parol kamida 8 ta belgi bo'lsin.");

  submit.disabled = true;
  try {
    if (state.mode === "register") await api.register(username, password);
    const { access_token } = await api.login(username, password);
    api.token = access_token;
    form.reset();
    showError(form, "");
    await showApp();
  } catch (error) {
    showError(form, error.message);
  } finally {
    submit.disabled = false;
  }
});

$$(".types button").forEach((button) =>
  button.addEventListener("click", () => {
    if (state.type === button.dataset.type) return;
    state.type = button.dataset.type;
    run(loadData);
  }),
);

$("#reading-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const value = Number(form.value.value);
  const date = form.date.value;
  const submit = $('[type="submit"]', form);

  if (form.value.value === "" || Number.isNaN(value)) return showError(form, "Hisoblagichdagi sonni yozing.");
  if (!date) return showError(form, "Sanani tanlang.");

  submit.disabled = true;
  try {
    await api.addReading(state.type, value, date);
    form.value.value = "";
    form.date.value = today();
    showError(form, "");
    await loadData();
    toast("Saqlandi");
  } catch (error) {
    if (error.status === 401) return run(() => Promise.reject(error));
    showError(form, error.message);
  } finally {
    submit.disabled = false;
  }
});

$("#scan-input").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;

  const form = $("#reading-form");
  const button = $("#scan-button");
  const label = $("span", button);
  button.classList.add("busy");
  label.textContent = "O'qilmoqda…";
  try {
    const { value } = await api.scanPhoto(file);
    form.value.value = value;
    form.value.focus();
    showError(form, "");
    toast("Son o'qildi — tekshirib, Saqlash ni bosing");
  } catch (error) {
    if (error.status === 401) return run(() => Promise.reject(error));
    showError(form, error.message);
  } finally {
    button.classList.remove("busy");
    label.textContent = "Rasmdan o'qish";
  }
});

$("#tariff-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const price = Number($("#tariff-price").value);
  if (!price || price <= 0) return toast("Narx 0 dan katta bo'lsin.");
  run(async () => {
    await api.setTariff(state.type, price);
    await loadData();
    toast("Narx saqlandi");
  });
});

$("#rows").addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button || !confirm("Shu ko'rsatkich o'chirilsinmi?")) return;
  run(async () => {
    await api.deleteReading(button.dataset.delete);
    await loadData();
    toast("O'chirildi");
  });
});

$("#logout").addEventListener("click", () => {
  api.token = null;
  showAuth();
});

if (api.token) run(showApp).then(() => { if ($("#app").hidden) showAuth(); });
else showAuth();
