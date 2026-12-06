const UNITS = { gas: "m³", electricity: "kVt·soat" };
const FRACTION_DIGITS = { gas: 2, electricity: 1 };
const INTEGER_DIGITS = 6;
const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];

const state = { type: "gas", mode: "login", readings: [], stats: [], tariffs: [], forecast: null, editing: null };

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

  const compact = chart.clientWidth < 480;
  const width = compact ? 380 : 640;
  const height = compact ? 230 : 260;
  const top = 30;
  const bottom = stats.some((s) => s.cost !== null) ? 50 : 30;
  const plotHeight = height - top - bottom;
  const slot = width / Math.max(stats.length, 6);
  const barWidth = Math.min(56, slot * 0.62);
  const highest = Math.max(...stats.map((s) => s.consumption), 1);
  const average = stats.reduce((sum, s) => sum + s.consumption, 0) / stats.length;
  const averageY = top + plotHeight - (average / highest) * plotHeight;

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
      ${stats.length > 1 ? `<line class="average" x1="0" x2="${width}" y1="${averageY}" y2="${averageY}"></line>` : ""}
    </svg>
    ${stats.length > 1 ? `<p class="chart-legend"><span class="dash" aria-hidden="true"></span>O'rtacha: ${formatNumber(Math.round(average))} ${unit} oyiga</p>` : ""}`;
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
      const editing = state.editing === r.id ? ' class="editing"' : "";
      return `
        <li${editing}>
          <time datetime="${r.date}">${formatDate(r.date)}</time>
          <span class="value">${formatNumber(r.value)}</span>
          ${used}
          <span class="actions">
            <button type="button" class="edit" data-edit="${r.id}" aria-label="${formatDate(r.date)} dagi ko'rsatkichni tahrirlash">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"/></svg>
            </button>
            <button type="button" class="delete" data-delete="${r.id}" aria-label="${formatDate(r.date)} dagi ko'rsatkichni o'chirish">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>
            </button>
          </span>
        </li>`;
    })
    .join("");
}

function renderForecast() {
  const box = $("#forecast");
  const forecast = state.forecast;
  const unit = UNITS[state.type];

  if (!forecast || forecast.next_consumption === null) {
    box.hidden = true;
    return;
  }

  const cost = forecast.next_cost === null ? "" : `<span class="forecast-cost">≈ ${formatMoney(forecast.next_cost)}</span>`;
  let note = "";
  if (forecast.warning) {
    note = `<p class="forecast-note warning">Oxirgi oy odatdagidan <b>${forecast.change_percent}%</b> ko'p sarflandi. Jihozlar va quvurlarni tekshirib ko'ring.</p>`;
  } else if (forecast.change_percent !== null && forecast.change_percent <= -10) {
    note = `<p class="forecast-note good">Oxirgi oy odatdagidan <b>${Math.abs(forecast.change_percent)}%</b> kam sarflandi.</p>`;
  }

  box.innerHTML = `
    <div class="forecast-main">
      <span class="forecast-label">Keyingi oy taxminan</span>
      <span class="forecast-value">${formatNumber(Math.round(forecast.next_consumption))} ${unit}</span>
      ${cost}
    </div>
    ${note}`;
  box.hidden = false;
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
  renderForecast();
  renderChart();
  renderRows();
}

async function loadData() {
  const [readings, stats, tariffs, forecast] = await Promise.all([
    api.readings(state.type),
    api.monthly(state.type),
    api.tariffs(),
    api.forecast(state.type),
  ]);
  Object.assign(state, { readings, stats, tariffs, forecast });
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
    stopEdit();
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
    if (state.editing) {
      await api.editReading(state.editing, state.type, value, date);
      stopEdit();
      toast("O'zgartirildi");
    } else {
      await api.addReading(state.type, value, date);
      form.value.value = "";
      form.date.value = today();
      toast("Saqlandi");
    }
    showError(form, "");
    await loadData();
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

function startEdit(id) {
  const reading = state.readings.find((r) => r.id === id);
  if (!reading) return;
  const form = $("#reading-form");
  state.editing = id;
  form.value.value = reading.value;
  form.date.value = reading.date;
  $("#edit-text").textContent = `${formatDate(reading.date)} dagi ko'rsatkich tahrirlanmoqda`;
  $("#edit-note").hidden = false;
  $("#value-label").textContent = "Ko'rsatkich";
  $('[type="submit"]', form).textContent = "O'zgarishni saqlash";
  showError(form, "");
  renderRows();
  form.scrollIntoView({ behavior: "smooth", block: "center" });
  form.value.focus({ preventScroll: true });
}

function stopEdit() {
  const form = $("#reading-form");
  state.editing = null;
  form.value.value = "";
  form.date.value = today();
  $("#edit-note").hidden = true;
  $("#value-label").textContent = "Yangi ko'rsatkich";
  $('[type="submit"]', form).textContent = "Saqlash";
  showError(form, "");
  renderRows();
}

$("#edit-cancel").addEventListener("click", stopEdit);

$("#rows").addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-edit]");
  if (editButton) return startEdit(Number(editButton.dataset.edit));

  const deleteButton = event.target.closest("[data-delete]");
  if (!deleteButton || !confirm("Shu ko'rsatkich o'chirilsinmi?")) return;
  run(async () => {
    const id = Number(deleteButton.dataset.delete);
    await api.deleteReading(id);
    if (state.editing === id) stopEdit();
    await loadData();
    toast("O'chirildi");
  });
});

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!$("#app").hidden) renderChart();
  }, 150);
});

$("#logout").addEventListener("click", () => {
  stopEdit();
  api.token = null;
  showAuth();
});

if (api.token) run(showApp).then(() => { if ($("#app").hidden) showAuth(); });
else showAuth();
