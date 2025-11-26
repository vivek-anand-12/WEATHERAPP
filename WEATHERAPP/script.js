/* ---------- IMPORTANT: put your OpenWeatherMap API key here ---------- */
const apiKey = "c3cfeb3b87fa283d253b3da92cbff663";
/* --------------------------------------------------------------------- */

const canvas = document.getElementById('weatherCanvas');
const ctx = canvas.getContext('2d');

const searchBtn = document.getElementById('searchBtn');
const locBtn = document.getElementById('locBtn');
const cityInput = document.getElementById('cityInput');
const errorBox = document.getElementById('error');

const weatherBox = document.getElementById('weatherBox');
const cityNameEl = document.getElementById('cityName');
const tempEl = document.getElementById('temperature');
const condEl = document.getElementById('condition');
const humidityEl = document.getElementById('humidity');
const windEl = document.getElementById('windSpeed');
const iconEl = document.getElementById('weatherIcon');
const forecastBox = document.getElementById('forecastBox');

const historyListEl = document.getElementById('historyList');
const clearHistoryBtn = document.getElementById('clearHistory');

let particleSystem = null; // holds active particle engine
let currentCondition = "";

/* ------------- Helpers: localStorage Recent Searches ------------- */
const HISTORY_KEY = 'weather_pro_history';
function getHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}
function saveHistory(arr) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(arr));
  renderHistory();
}
function addToHistory(city) {
  if (!city) return;
  let arr = getHistory();
  city = city.trim();
  arr = arr.filter(c => c.toLowerCase() !== city.toLowerCase());
  arr.unshift(city);
  if (arr.length > 6) arr = arr.slice(0,6);
  saveHistory(arr);
}
function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
}
function renderHistory() {
  historyListEl.innerHTML = '';
  const arr = getHistory();
  if (arr.length === 0) {
    historyListEl.innerHTML = `<span style="opacity:0.75;font-size:13px">no recent</span>`;
    return;
  }
  arr.forEach(city => {
    const chip = document.createElement('button');
    chip.className = 'history-chip';
    chip.textContent = city;
    chip.onclick = () => { cityInput.value = city; fetchWeather(`q=${encodeURIComponent(city)}`); };
    historyListEl.appendChild(chip);
  });
}

/* ---------------- Resize canvas to screen ---------------- */
function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

/* ----------------- Particle engine (rain/snow/clouds) ----------------- */
class Particle {
  constructor(x,y,vx,vy,size,alpha,type, extra={}) {
    this.x=x; this.y=y; this.vx=vx; this.vy=vy; this.size=size; this.alpha=alpha;
    this.type=type; this.extra = extra;
  }
  update(dt) {
    this.x += this.vx*dt;
    this.y += this.vy*dt;
    // slight horizontal oscillation for snow
    if (this.type === 'snow') {
      this.x += Math.sin((this.y+this.x)/50) * 0.3;
    }
    // wrap
    if (this.y > canvas.height + 50) {
      this.y = -20;
      this.x = Math.random()*canvas.width;
    }
    if (this.x < -50) this.x = canvas.width + 50;
    if (this.x > canvas.width + 50) this.x = -50;
  }
  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = this.alpha;
    if (this.type === 'rain') {
      ctx.strokeStyle = 'rgba(200,220,255,0.8)';
      ctx.lineWidth = this.size;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(this.x - this.vx*0.02, this.y - this.vy*0.02);
      ctx.stroke();
    } else if (this.type === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI*2);
      ctx.fill();
    } else if (this.type === 'cloud') {
      // simple soft cloud blob
      const grad = ctx.createRadialGradient(this.x, this.y, this.size*0.2, this.x, this.y, this.size);
      grad.addColorStop(0,'rgba(255,255,255,0.95)');
      grad.addColorStop(1,'rgba(255,255,255,0.07)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(this.x, this.y, this.size*1.6, this.size, 0, 0, Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
}

class ParticleSystem {
  constructor() {
    this.particles = [];
    this.last = performance.now();
    this.running = false;
    this.type = 'clear';
  }
  start(type) {
    this.type = type;
    this.particles = [];
    const now = performance.now();
    this.last = now - 16;
    // create initial particles based on type
    if (type === 'rain') {
      for (let i=0;i<900;i++){
        this.particles.push(this.createRain());
      }
    } else if (type === 'snow') {
      for (let i=0;i<240;i++){
        this.particles.push(this.createSnow());
      }
    } else if (type === 'cloud') {
      for (let i=0;i<28;i++){
        this.particles.push(this.createCloud());
      }
    } else {
      // clear => gentle few clouds
      for (let i=0;i<12;i++) this.particles.push(this.createCloud());
    }
    if (!this.running) { this.running = true; this.loop(); }
  }
  stop() {
    this.running = false;
  }
  createRain() {
    const x = Math.random()*canvas.width;
    const y = Math.random()*canvas.height;
    const vx = -60 - Math.random()*80;
    const vy = 600 + Math.random()*400;
    const size = 1 + Math.random()*1;
    const alpha = 0.6 + Math.random()*0.25;
    return new Particle(x,y,vx,vy,size,alpha,'rain');
  }
  createSnow() {
    const x = Math.random()*canvas.width;
    const y = Math.random()*canvas.height;
    const vx = -10 + Math.random()*20;
    const vy = 30 + Math.random()*40;
    const size = 1.5 + Math.random()*3;
    const alpha = 0.7 + Math.random()*0.3;
    return new Particle(x,y,vx,vy,size,alpha,'snow');
  }
  createCloud() {
    const x = Math.random()*canvas.width;
    const y = Math.random()*canvas.height*0.45;
    const vx = -10 - Math.random()*30;
    const vy = 0;
    const size = 40 + Math.random()*120;
    const alpha = 0.9;
    return new Particle(x,y,vx,vy,size,alpha,'cloud');
  }

  loop() {
    if (!this.running) return;
    const now = performance.now();
    const dt = (now - this.last) / 1000; // seconds
    this.last = now;

    // clear canvas softly
    ctx.clearRect(0,0,canvas.width,canvas.height);

    // draw a subtle dark overlay for contrast depending on condition
    if (this.type === 'rain' || this.type === 'snow' || this.type === 'cloud') {
      // darker tint
      ctx.fillStyle = "rgba(8,12,22,0.08)";
      ctx.fillRect(0,0,canvas.width,canvas.height);
    }

    for (let p of this.particles) {
      p.update(dt);
      p.draw(ctx);
    }

    // for rain add splashes / motion blur (already handled by stroke length)
    requestAnimationFrame(() => this.loop());
  }
}

/* ------------ High level functions to toggle effects ------------ */
function setWeatherEffects(conditionMain) {
  currentCondition = conditionMain || '';
  // lazy-create particle system
  if (!particleSystem) particleSystem = new ParticleSystem();

  if (/rain|drizzle|thunder/i.test(conditionMain)) {
    particleSystem.start('rain');
    showSunGlow(false);
  } else if (/snow/i.test(conditionMain)) {
    particleSystem.start('snow');
    showSunGlow(false);
  } else if (/cloud/i.test(conditionMain)) {
    particleSystem.start('cloud');
    showSunGlow(false);
  } else {
    // clear / sunny
    particleSystem.start('cloud'); // gentle clouds to look lively
    showSunGlow(true);
  }
}

/* small sun glow element for clear */
function showSunGlow(show) {
  let el = document.querySelector('.sun-glow');
  if (show) {
    if (!el) {
      el = document.createElement('div');
      el.className = 'sun-glow';
      el.style.background = 'radial-gradient(circle at 30% 30%, rgba(255,255,170,0.9), rgba(255,200,80,0.05), transparent)';
      document.body.appendChild(el);
    }
    el.style.display = 'block';
  } else if (el) {
    el.style.display = 'none';
  }
}

/* -------------------- Fetch weather & forecast -------------------- */
function fetchWeather(query) {
  errorBox.innerText = '';
  const url = `https://api.openweathermap.org/data/2.5/weather?${query}&appid=${apiKey}&units=metric`;
  fetch(url)
    .then(r => r.json())
    .then(data => {
      if (!data || data.cod === "404" || data.cod === 404) {
        showError('City not found!');
        return;
      }
      showWeather(data);
      addToHistory(data.name);
      fetchForecast(data.coord.lat, data.coord.lon);
    })
    .catch(err => {
      console.error(err);
      showError('Network error');
    });
}

function fetchForecast(lat, lon) {
  const url = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric`;

  fetch(url)
    .then(r => r.json())
    .then(data => {
      if (!data || !data.list) return;
      renderForecast(data.list);
    })
    .catch(err => console.error(err));
}

function showWeather(data) {
  weatherBox.style.display = 'block';
  cityNameEl.innerText = `${data.name}, ${data.sys && data.sys.country ? data.sys.country : ''}`;
  tempEl.innerText = `${Math.round(data.main.temp)}°C`;
  condEl.innerText = data.weather[0].description;
  humidityEl.innerText = `Humidity: ${data.main.humidity}%`;
  windEl.innerText = `Wind: ${data.wind.speed} m/s`;
  iconEl.src = `https://openweathermap.org/img/wn/${data.weather[0].icon}@2x.png`;

  setWeatherEffects(data.weather[0].main);
}

/* pick daily forecast entries from 3-hour list (take the first occurrence per date) */
function renderForecast(list) {
  forecastBox.innerHTML = '';
  const daily = {};
  for (const item of list) {
    const date = item.dt_txt.split(' ')[0];
    if (!daily[date]) daily[date] = item;
  }
  const keys = Object.keys(daily).slice(1,6); // next 5 days (skip today)
  for (const date of keys) {
    const item = daily[date];
    const d = new Date(date);
    const dayName = d.toLocaleDateString(undefined,{weekday:'short'});
    const temp = Math.round(item.main.temp);
    const icon = item.weather[0].icon;
    const el = document.createElement('div');
    el.className = 'day';
    el.innerHTML = `<h4>${dayName}</h4>
                    <img src="https://openweathermap.org/img/wn/${icon}.png" alt="">
                    <p>${temp}°C</p>`;
    forecastBox.appendChild(el);
  }
}

/* --------------------- UI helpers --------------------- */
function showError(msg) {
  errorBox.innerText = msg;
  weatherBox.style.display = 'none';
  forecastBox.innerHTML = '';
  setWeatherEffects('cloud'); // subtle effect
}

/* --------------------- Event bindings --------------------- */
searchBtn.addEventListener('click', () => {
  const city = cityInput.value.trim();
  if (!city) { showError('Enter a city name'); return; }
  fetchWeather(`q=${encodeURIComponent(city)}`);
});
cityInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') searchBtn.click(); });

locBtn.addEventListener('click', () => {
  if (!navigator.geolocation) { showError('Geolocation not supported'); return; }
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude, longitude } = pos.coords;
    fetchWeather(`lat=${latitude}&lon=${longitude}`);
  }, () => showError('Location access denied'));
});

clearHistoryBtn.addEventListener('click', () => clearHistory());

/* Initial render */
renderHistory();
setWeatherEffects('cloud'); // start with gentle clouds

/* If user had a previous city, auto-load first item */
const hist = getHistory();
if (hist.length > 0) {
  // try to show last searched automatically
  setTimeout(() => fetchWeather(`q=${encodeURIComponent(hist[0])}`), 600);
}
