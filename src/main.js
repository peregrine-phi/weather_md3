import './style.css';

/* ==========================================================================
   1. GLOBAL SYSTEM STATE
   ========================================================================== */
const state = {
  activeCity: {
    name: '北京市',
    lat: 39.9042,
    lon: 116.4074,
    isLocal: false
  },
  weatherData: null,
  aqiData: null,
  savedCities: [],
  settings: {
    unit: 'C',          // C / F
    darkMode: true,
    autoLocate: true
  },
  debouncerTimer: null
};

/* WMO Weather Code Chinese Descriptions & Basic Categories */
const WMO_MAP = {
  0: { desc: '晴朗', icon: 'wb_sunny', theme: 'sunny' },
  1: { desc: '晴间多云', icon: 'partly_cloudy_day', theme: 'sunny' },
  2: { desc: '多云', icon: 'partly_cloudy_day', theme: 'sunny' },
  3: { desc: '阴天', icon: 'cloud', theme: 'cloudy' },
  45: { desc: '雾', icon: 'foggy', theme: 'cloudy' },
  48: { desc: '雾淞', icon: 'foggy', theme: 'cloudy' },
  51: { desc: '轻毛毛雨', icon: 'water_drop', theme: 'rainy' },
  53: { desc: '中毛毛雨', icon: 'water_drop', theme: 'rainy' },
  55: { desc: '重毛毛雨', icon: 'water_drop', theme: 'rainy' },
  56: { desc: '轻冻毛毛雨', icon: 'weather_hail', theme: 'rainy' },
  57: { desc: '重冻毛毛雨', icon: 'weather_hail', theme: 'rainy' },
  61: { desc: '小雨', icon: 'rainy', theme: 'rainy' },
  63: { desc: '中雨', icon: 'rainy', theme: 'rainy' },
  65: { desc: '大雨', icon: 'rainy_heavy', theme: 'rainy' },
  66: { desc: '轻冻雨', icon: 'weather_hail', theme: 'rainy' },
  67: { desc: '重冻雨', icon: 'weather_hail', theme: 'rainy' },
  71: { desc: '小雪', icon: 'ac_unit', theme: 'snowy' },
  73: { desc: '中雪', icon: 'ac_unit', theme: 'snowy' },
  75: { desc: '大雪', icon: 'snowing', theme: 'snowy' },
  77: { desc: '雪粒', icon: 'ac_unit', theme: 'snowy' },
  80: { desc: '弱阵雨', icon: 'rainy', theme: 'rainy' },
  81: { desc: '中阵雨', icon: 'rainy', theme: 'rainy' },
  82: { desc: '强阵雨', icon: 'rainy_heavy', theme: 'rainy' },
  85: { desc: '弱阵雪', icon: 'snowing', theme: 'snowy' },
  86: { desc: '强阵雪', icon: 'snowing', theme: 'snowy' },
  95: { desc: '雷阵雨', icon: 'thunderstorm', theme: 'rainy' },
  96: { desc: '雷阵雨伴有小冰雹', icon: 'thunderstorm', theme: 'rainy' },
  99: { desc: '雷阵雨伴有强冰雹', icon: 'thunderstorm', theme: 'rainy' }
};

/* ==========================================================================
   2. HELPER FUNCTIONS
   ========================================================================== */

/* Show MD3 bottom toast popup notification */
function showToast(text, iconName = 'info') {
  const toast = document.getElementById('toast-message');
  const icon = document.getElementById('toast-icon');
  const label = document.getElementById('toast-text');
  
  icon.textContent = iconName;
  label.textContent = text;
  
  toast.classList.add('show');
  
  setTimeout(() => {
    toast.classList.remove('show');
  }, 3000);
}

/* Show/Hide system loading screen overlay */
function showLoader(text = '正在定位当前位置...') {
  const loader = document.getElementById('global-loader');
  const loaderText = document.getElementById('loader-text');
  loaderText.textContent = text;
  loader.style.display = 'flex';
  loader.style.opacity = '1';
}

function hideLoader() {
  const loader = document.getElementById('global-loader');
  loader.style.opacity = '0';
  setTimeout(() => {
    loader.style.display = 'none';
  }, 400);
}

/* Load persistent state configurations from LocalStorage */
function loadLocalStorage() {
  // Load settings
  const localSettings = localStorage.getItem('weather_settings');
  if (localSettings) {
    state.settings = { ...state.settings, ...JSON.parse(localSettings) };
  }
  
  // Load saved cities
  const localCities = localStorage.getItem('weather_saved_cities');
  if (localCities) {
    state.savedCities = JSON.parse(localCities);
  } else {
    // Default saved cities
    state.savedCities = [
      { name: '北京市', lat: 39.9042, lon: 116.4074, isLocal: false },
      { name: '上海市', lat: 31.2304, lon: 121.4737, isLocal: false },
      { name: '广州市', lat: 23.1291, lon: 113.2644, isLocal: false },
      { name: '深圳市', lat: 22.5431, lon: 114.0579, isLocal: false }
    ];
    localStorage.setItem('weather_saved_cities', JSON.stringify(state.savedCities));
  }
}

/* Convert Celsius to Fahrenheit if preferred */
function formatTemp(tempC) {
  if (state.settings.unit === 'F') {
    return Math.round((tempC * 9/5) + 32);
  }
  return Math.round(tempC);
}

/* Format date descriptions dynamically */
function formatDate(timeStr) {
  const date = new Date(timeStr);
  const options = { weekday: 'long', month: 'short', day: 'numeric' };
  return date.toLocaleDateString('zh-CN', options);
}

function formatTime(timeStr) {
  const date = new Date(timeStr);
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/* Decode Wind direction to Cardinal Compass directions */
function getWindDirection(deg) {
  const dirs = ['北风', '东北风', '东风', '东南风', '南风', '西南风', '西风', '西北风'];
  const index = Math.round(((deg % 360) / 45)) % 8;
  return dirs[index];
}

/* ==========================================================================
   3. DYNAMIC VECTOR WEATHER ART DESIGN
   ========================================================================== */
function getWeatherSVG(weatherCode, isDay = 1) {
  const mapped = WMO_MAP[weatherCode] || { theme: 'sunny' };
  const theme = mapped.theme;

  // Render SVG depending on Weather category
  if (theme === 'sunny' && isDay) {
    return `
      <svg class="weather-art-svg" viewBox="0 0 100 100" id="weather-illustration">
        <style>
          @keyframes rotate-rays { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
          .sun-core { fill: #f59e0b; }
          .sun-glow { fill: #fbbf24; transform-origin: 50px 50px; animation: rotate-rays 30s linear infinite; }
        </style>
        <g class="sun-glow">
          <rect x="47" y="10" width="6" height="80" rx="3" opacity="0.8"/>
          <rect x="47" y="10" width="6" height="80" rx="3" transform="rotate(30 50 50)" opacity="0.8"/>
          <rect x="47" y="10" width="6" height="80" rx="3" transform="rotate(60 50 50)" opacity="0.8"/>
          <rect x="47" y="10" width="6" height="80" rx="3" transform="rotate(90 50 50)" opacity="0.8"/>
          <rect x="47" y="10" width="6" height="80" rx="3" transform="rotate(120 50 50)" opacity="0.8"/>
          <rect x="47" y="10" width="6" height="80" rx="3" transform="rotate(150 50 50)" opacity="0.8"/>
        </g>
        <circle cx="50" cy="50" r="22" class="sun-core" />
      </svg>
    `;
  } else if (!isDay) {
    // Night graphic
    return `
      <svg class="weather-art-svg" viewBox="0 0 100 100" id="weather-illustration">
        <style>
          @keyframes pulse-luna { 0%, 100% { transform: scale(1); filter: drop-shadow(0 0 4px #c084fc); } 50% { transform: scale(1.05); filter: drop-shadow(0 0 16px #a855f7); } }
          @keyframes star-twinkle { 0%, 100% { opacity: 0.3; } 50% { opacity: 1; } }
          .luna { fill: #e9d5ff; transform-origin: 45px 50px; animation: pulse-luna 6s ease-in-out infinite; }
          .star-dot { fill: #ffffff; animation: star-twinkle 3s ease-in-out infinite; }
        </style>
        <circle cx="15" cy="25" r="1.5" class="star-dot" style="animation-delay: 0s;"/>
        <circle cx="85" cy="20" r="1" class="star-dot" style="animation-delay: 1.5s;"/>
        <circle cx="75" cy="75" r="1.5" class="star-dot" style="animation-delay: 0.8s;"/>
        <circle cx="25" cy="70" r="1.2" class="star-dot" style="animation-delay: 2.2s;"/>
        <path d="M35,25 A25,25 0 1,0 75,65 A20,20 0 1,1 35,25 Z" class="luna" />
      </svg>
    `;
  } else if (theme === 'cloudy') {
    return `
      <svg class="weather-art-svg" viewBox="0 0 100 100" id="weather-illustration">
        <style>
          @keyframes float-cloud-1 { 0%, 100% { transform: translateX(0px); } 50% { transform: translateX(5px); } }
          @keyframes float-cloud-2 { 0%, 100% { transform: translateX(0px); } 50% { transform: translateX(-4px); } }
          .cloud-main { fill: #e2e8f0; animation: float-cloud-1 6s ease-in-out infinite; }
          .cloud-sub { fill: #94a3b8; animation: float-cloud-2 8s ease-in-out infinite; }
          .sun-peeking { fill: #fbbf24; }
        </style>
        <circle cx="36" cy="38" r="15" class="sun-peeking" />
        <path d="M 25,65 A 15,15 0 0,1 46,50 A 18,18 0 0,1 78,54 A 12,12 0 0,1 75,75 Z" class="cloud-sub" opacity="0.8" />
        <path d="M 35,70 A 12,12 0 0,1 52,58 A 15,15 0 0,1 82,62 A 10,10 0 0,1 78,80 Z" class="cloud-main" />
      </svg>
    `;
  } else if (theme === 'rainy') {
    // Check if WMO is thunderstorm (95, 96, 99)
    const isThunder = [95, 96, 99].includes(weatherCode);
    if (isThunder) {
      return `
        <svg class="weather-art-svg" viewBox="0 0 100 100" id="weather-illustration">
          <style>
            @keyframes storm-flash { 0%, 100% { opacity: 0.1; } 48%, 52% { opacity: 0.1; } 50% { opacity: 1; } }
            @keyframes bolt-strike { 0%, 100% { opacity: 0; } 50%, 54% { opacity: 1; } 51%, 55% { opacity: 0; } }
            .storm-cloud-1 { fill: #334155; }
            .storm-cloud-2 { fill: #1e293b; }
            .bolt { fill: #fbbf24; animation: bolt-strike 4s ease-in-out infinite; }
            .ambient-flash { fill: #fef08a; animation: storm-flash 4s ease-in-out infinite; opacity: 0.1; }
          </style>
          <rect x="0" y="0" width="100" height="100" class="ambient-flash"/>
          <path d="M 25,55 A 15,15 0 0,1 46,40 A 18,18 0 0,1 78,44 A 12,12 0 0,1 75,65 Z" class="storm-cloud-1" />
          <path d="M 32,60 A 12,12 0 0,1 48,48 A 15,15 0 0,1 80,52 A 10,10 0 0,1 77,70 Z" class="storm-cloud-2" transform="translate(-5, 4)" />
          <polygon points="46,55 52,55 42,73 50,73 36,92 44,76 36,76" class="bolt" />
        </svg>
      `;
    }
    // Normal Rain
    return `
      <svg class="weather-art-svg" viewBox="0 0 100 100" id="weather-illustration">
        <style>
          @keyframes drip-fall { 0% { transform: translateY(0px); opacity: 0; } 25% { opacity: 1; } 100% { transform: translateY(28px); opacity: 0; } }
          .cloud-body { fill: #94a3b8; }
          .drip { fill: #38bdf8; animation: drip-fall 1.5s linear infinite; }
        </style>
        <path d="M 25,55 A 15,15 0 0,1 46,40 A 18,18 0 0,1 78,44 A 12,12 0 0,1 75,65 Z" class="cloud-body" />
        <rect x="35" y="65" width="2" height="7" rx="1" class="drip" style="animation-delay: 0s;"/>
        <rect x="47" y="65" width="2" height="7" rx="1" class="drip" style="animation-delay: 0.5s;"/>
        <rect x="58" y="65" width="2" height="7" rx="1" class="drip" style="animation-delay: 0.25s;"/>
        <rect x="70" y="65" width="2" height="7" rx="1" class="drip" style="animation-delay: 0.75s;"/>
      </svg>
    `;
  } else if (theme === 'snowy') {
    return `
      <svg class="weather-art-svg" viewBox="0 0 100 100" id="weather-illustration">
        <style>
          @keyframes drift-snow { 0% { transform: translateY(0px) rotate(0deg); opacity: 0; } 25% { opacity: 1; } 100% { transform: translateY(28px) rotate(180deg); opacity: 0; } }
          .cloud-snow-base { fill: #cbd5e1; }
          .flake-symbol { fill: #99f6e4; animation: drift-snow 2.5s linear infinite; transform-origin: center; display: block; }
        </style>
        <path d="M 25,55 A 15,15 0 0,1 46,40 A 18,18 0 0,1 78,44 A 12,12 0 0,1 75,65 Z" class="cloud-snow-base" />
        <text x="35" y="68" class="flake-symbol" font-size="10" style="animation-delay: 0s;">❄</text>
        <text x="50" y="68" class="flake-symbol" font-size="7" style="animation-delay: 0.8s;">❄</text>
        <text x="63" y="68" class="flake-symbol" font-size="9" style="animation-delay: 0.4s;">❄</text>
        <text x="73" y="68" class="flake-symbol" font-size="6" style="animation-delay: 1.2s;">❄</text>
      </svg>
    `;
  }
}

/* Dynamic float background canvas simulation for Snow and Rain details */
let activeParticles = [];
let particlesAnimationId = null;

function stopParticlesSimulation() {
  if (particlesAnimationId) {
    cancelAnimationFrame(particlesAnimationId);
    particlesAnimationId = null;
  }
  activeParticles = [];
}

function startParticlesSimulation(weatherTheme) {
  stopParticlesSimulation();
  
  const canvas = document.getElementById('weather-particles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  
  const resizeCanvas = () => {
    const parent = canvas.parentElement;
    canvas.width = parent.clientWidth;
    canvas.height = parent.clientHeight;
  };
  
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas, { passive: true });
  
  const maxParticles = ['rainy', 'snowy'].includes(weatherTheme) ? 35 : 0;
  if (maxParticles === 0) return;
  
  for (let i = 0; i < maxParticles; i++) {
    activeParticles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: weatherTheme === 'snowy' ? Math.random() * 2 + 1 : Math.random() * 0.8 + 0.5,
      d: Math.random() * maxParticles,
      v: weatherTheme === 'snowy' ? Math.random() * 0.8 + 0.4 : Math.random() * 4 + 3
    });
  }
  
  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = weatherTheme === 'snowy' ? 'rgba(255, 255, 255, 0.75)' : 'rgba(56, 189, 248, 0.45)';
    
    for (let i = 0; i < activeParticles.length; i++) {
      const p = activeParticles[i];
      ctx.beginPath();
      
      if (weatherTheme === 'snowy') {
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2, true);
        ctx.fill();
        
        p.y += p.v;
        p.x += Math.sin(p.d) * 0.3;
      } else {
        // Rain lines
        ctx.fillRect(p.x, p.y, p.r, 8);
        p.y += p.v;
      }
      
      p.d += 0.01;
      
      // Reset particles offscreen
      if (p.y > canvas.height) {
        activeParticles[i] = {
          x: Math.random() * canvas.width,
          y: -10,
          r: p.r,
          d: p.d,
          v: p.v
        };
      }
    }
    
    particlesAnimationId = requestAnimationFrame(draw);
  };
  
  draw();
}

/* ==========================================================================
   4. SYSTEM CORE LOADER ENGINE
   ========================================================================== */

/* Main Function: Fetch Weather & Air Quality API, Update Whole Dashboard */
async function loadCityWeather(lat, lon, cityName, isLocal = false) {
  showLoader(`正在获取 ${cityName} 的天气预报...`);
  
  try {
    // Set active state
    state.activeCity = { name: cityName, lat, lon, isLocal };
    
    // Construct URLs
    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,relative_humidity_2m,weather_code,uv_index,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,uv_index_max,precipitation_probability_max&timezone=auto`;
    const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm2_5,pm10,nitrogen_dioxide,ozone`;
    
    // Double Parallel Fetch
    const [weatherRes, aqiRes] = await Promise.all([
      fetch(weatherUrl).then(res => {
        if (!res.ok) throw new Error('天气预报服务响应失败');
        return res.json();
      }),
      fetch(aqiUrl).then(res => {
        if (!res.ok) throw new Error('空气质量指数服务响应失败');
        return res.json();
      })
    ]);
    
    state.weatherData = weatherRes;
    state.aqiData = aqiRes;
    
    // Render
    updateHeroWeatherCard();
    updateHourlyForecast();
    updateWeeklyForecast();
    updateMetricsGrid();
    
    // Pin active indicator updates
    updateFavoriteIcons();
    
    // Switch to forecast panel if not active
    switchView('forecast');
    
    showToast(`已成功载入 ${cityName} 最新天气。`, 'done');
  } catch (err) {
    console.error(err);
    showToast('天气数据更新失败，请重试', 'error');
  } finally {
    hideLoader();
  }
}

/* --- RENDER 1: DYNAMIC HERO HEADER CARD --- */
function updateHeroWeatherCard() {
  const current = state.weatherData.current;
  const daily = state.weatherData.daily;
  const decoded = WMO_MAP[current.weather_code] || { desc: '未知天气', icon: 'wb_sunny', theme: 'sunny' };
  
  // Set details
  document.getElementById('hero-city-name').textContent = state.activeCity.name;
  
  // Date time
  const isDay = current.is_day;
  const localTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  const localDate = formatDate(state.weatherData.current.time);
  document.getElementById('hero-date-time').textContent = `${localDate} | 当地时间 ${localTime}`;
  
  // High / Low spans
  const minTemp = formatTemp(daily.temperature_2m_min[0]);
  const maxTemp = formatTemp(daily.temperature_2m_max[0]);
  const unitChar = state.settings.unit === 'F' ? '°F' : '°C';
  document.getElementById('hero-temp-range').textContent = `最高 ${maxTemp}${unitChar} / 最低 ${minTemp}${unitChar}`;
  
  // Apparent and text description
  document.getElementById('hero-temp').textContent = formatTemp(current.temperature_2m);
  document.getElementById('hero-unit').textContent = `°${state.settings.unit}`;
  document.getElementById('hero-weather-text').textContent = decoded.desc;
  
  // Adjust dynamic weather themes on Body class list
  const themeCategory = decoded.theme;
  const body = document.body;
  
  // Remove existing themes
  body.className = '';
  
  // Add dark/light modes
  if (state.settings.darkMode) {
    body.classList.add('theme-dark');
  } else {
    body.classList.add('theme-light');
  }
  
  // Add weather states
  if (!isDay) {
    body.classList.add('weather-night');
  } else {
    body.classList.add(`weather-${themeCategory}`);
  }
  
  // Inject Hero Vector Art SVG
  const artPanel = document.getElementById('hero-art-panel');
  const existingArt = document.getElementById('weather-illustration');
  if (existingArt) existingArt.remove();
  
  const svgMarkup = getWeatherSVG(current.weather_code, isDay);
  artPanel.insertAdjacentHTML('beforeend', svgMarkup);
  
  // Trigger particle simulation details
  startParticlesSimulation(!isDay ? 'night' : themeCategory);
}

/* --- RENDER 2: SCROLLABLE HOURLY TILES --- */
function updateHourlyForecast() {
  const hourly = state.weatherData.hourly;
  const container = document.getElementById('hourly-list');
  container.innerHTML = '';
  
  const currentHourIdx = new Date().getHours();
  const unitChar = state.settings.unit === 'F' ? '°' : '°';
  
  // Render next 24 hours
  for (let i = currentHourIdx; i < currentHourIdx + 24; i++) {
    const timeStr = hourly.time[i];
    const tempVal = formatTemp(hourly.temperature_2m[i]);
    const wCode = hourly.weather_code[i];
    const rainProb = hourly.precipitation_probability[i];
    
    const decoded = WMO_MAP[wCode] || { icon: 'wb_sunny' };
    const timeLabel = i === currentHourIdx ? '现在' : formatTime(timeStr);
    
    // Create card node
    const activeClass = i === currentHourIdx ? 'active' : '';
    
    const tile = `
      <div class="hourly-item ${activeClass}" data-hour-index="${i}">
        <span class="hourly-time">${timeLabel}</span>
        <span class="material-symbols-outlined hourly-icon">${decoded.icon}</span>
        <span class="hourly-temp">${tempVal}${unitChar}</span>
        ${rainProb > 20 ? `<span class="hourly-pop"><span class="material-symbols-outlined" style="font-size: 10px;">water_drop</span>${rainProb}%</span>` : ''}
      </div>
    `;
    
    container.insertAdjacentHTML('beforeend', tile);
  }
}

/* --- RENDER 3: 7-DAY FORECAST WITH RELATIVE TEMPERATURE RANGE BARS --- */
function updateWeeklyForecast() {
  const daily = state.weatherData.daily;
  const container = document.getElementById('weekly-list');
  container.innerHTML = '';
  
  // Find global min/max for the entire week to set relative range spans
  const weekMin = Math.min(...daily.temperature_2m_min);
  const weekMax = Math.max(...daily.temperature_2m_max);
  const weekDiff = weekMax - weekMin;
  
  const unitChar = state.settings.unit === 'F' ? '°' : '°';
  
  for (let i = 0; i < 7; i++) {
    const timeStr = daily.time[i];
    const minVal = daily.temperature_2m_min[i];
    const maxVal = daily.temperature_2m_max[i];
    const wCode = daily.weather_code[i];
    const rainProb = daily.precipitation_probability_max[i];
    
    const decoded = WMO_MAP[wCode] || { desc: '晴', icon: 'wb_sunny' };
    
    // Compute day string
    let dayLabel = formatDate(timeStr).split(' ')[0]; // E.g., 星期一
    if (i === 0) dayLabel = '今天';
    
    // Calculate percentages for temperature range layout
    const leftPercent = weekDiff > 0 ? ((minVal - weekMin) / weekDiff) * 100 : 0;
    const widthPercent = weekDiff > 0 ? ((maxVal - minVal) / weekDiff) * 100 : 100;
    
    const row = `
      <div class="weekly-row">
        <span class="weekly-day">${dayLabel}</span>
        <div class="weekly-cond">
          <span class="material-symbols-outlined weekly-row-icon">${decoded.icon}</span>
          <span>${decoded.desc}</span>
        </div>
        <span class="weekly-pop">${rainProb > 10 ? rainProb + '%' : ''}</span>
        
        <div class="weekly-temp-bar-wrapper">
          <span class="weekly-temp-min">${formatTemp(minVal)}${unitChar}</span>
          <div class="weekly-temp-track">
            <div class="weekly-temp-fill" style="left: ${leftPercent}%; width: ${widthPercent}%;"></div>
          </div>
          <span class="weekly-temp-max">${formatTemp(maxVal)}${unitChar}</span>
        </div>
      </div>
    `;
    
    container.insertAdjacentHTML('beforeend', row);
  }
}

/* --- RENDER 4: METRICS & GRIDS --- */
function updateMetricsGrid() {
  const current = state.weatherData.current;
  const daily = state.weatherData.daily;
  const aqiCurrent = state.aqiData.current;
  
  // 1. Air Quality
  const usAqi = Math.round(aqiCurrent.pm2_5 * 2); // Approximation of US AQI based on PM2.5
  let aqiText = '优';
  let badgeClass = 'aqi-good';
  let adviceText = '空气质量非常好，适合开展户外活动。';
  let pinPercent = (usAqi / 300) * 100;
  if (pinPercent > 100) pinPercent = 100;
  
  if (usAqi > 50 && usAqi <= 100) {
    aqiText = '良';
    badgeClass = 'aqi-moderate';
    adviceText = '空气质量良好，敏感人群可以适当防护。';
  } else if (usAqi > 100 && usAqi <= 150) {
    aqiText = '轻度污染';
    badgeClass = 'aqi-sensitive';
    adviceText = '轻微污染，建议减少剧烈户外体力消耗。';
  } else if (usAqi > 150) {
    aqiText = '中重度污染';
    badgeClass = 'aqi-unhealthy';
    adviceText = '污染严重！请尽量待在室内，关闭门窗。';
  }
  
  document.getElementById('aqi-val').textContent = usAqi;
  const badge = document.getElementById('aqi-badge');
  badge.textContent = aqiText;
  badge.className = `aqi-badge ${badgeClass}`;
  document.getElementById('aqi-pin').style.left = `${pinPercent}%`;
  
  document.getElementById('pm25-val').textContent = Math.round(aqiCurrent.pm2_5) + ' µg/m³';
  document.getElementById('pm10-val').textContent = Math.round(aqiCurrent.pm10) + ' µg/m³';
  document.getElementById('no2-val').textContent = Math.round(aqiCurrent.nitrogen_dioxide) + ' µg/m³';
  document.getElementById('o3-val').textContent = Math.round(aqiCurrent.ozone) + ' µg/m³';
  
  // 2. Wind Direction & Compass
  const wSpeed = current.wind_speed_10m;
  const wDir = current.wind_direction_10m;
  document.getElementById('wind-speed-val').textContent = `${wSpeed.toFixed(1)} km/h`;
  document.getElementById('wind-dir-val').textContent = `${getWindDirection(wDir)} (${wDir}°)`;
  
  // Rotate compass arrow needle
  const compassGroup = document.getElementById('wind-arrow-group');
  compassGroup.setAttribute('transform', `rotate(${wDir} 50 50)`);
  
  // 3. Sunrise / Sunset (Solar Curve position math model)
  const sunriseStr = daily.sunrise[0];
  const sunsetStr = daily.sunset[0];
  document.getElementById('sunrise-val').textContent = formatTime(sunriseStr);
  document.getElementById('sunset-val').textContent = formatTime(sunsetStr);
  
  const riseDate = new Date(sunriseStr);
  const setDate = new Date(sunsetStr);
  const now = new Date();
  
  const sunNode = document.getElementById('sun-node');
  
  if (now > riseDate && now < setDate) {
    // Sun is up! Calculate coordinates relative to parabolic arc
    // y = 45 - 35 * sin(pi * progress)
    // x = 10 + 80 * progress
    const totalDaytime = setDate - riseDate;
    const progress = (now - riseDate) / totalDaytime;
    
    const cx = 10 + (80 * progress);
    const cy = 45 - (35 * Math.sin(Math.PI * progress));
    
    sunNode.setAttribute('cx', cx.toString());
    sunNode.setAttribute('cy', cy.toString());
    sunNode.style.display = 'block';
  } else {
    // Sun is down
    sunNode.style.display = 'none';
  }
  
  // 4. UV Index
  const uvMax = daily.uv_index_max[0];
  document.getElementById('uv-val').textContent = uvMax.toFixed(1);
  const uvPercent = (uvMax / 12) * 100;
  document.getElementById('uv-fill').style.width = `${uvPercent > 100 ? 100 : uvPercent}%`;
  
  let uvAdvice = '紫外线弱，无需特殊防护。';
  if (uvMax >= 3 && uvMax < 6) uvAdvice = '中等。防晒：涂抹防晒霜，戴墨镜。';
  else if (uvMax >= 6 && uvMax < 8) uvAdvice = '强！戴防晒帽、太阳伞，躲避强日光。';
  else if (uvMax >= 8) uvAdvice = '极强！避免日晒，外出涂抹高倍SPF防晒。';
  document.getElementById('uv-advice').textContent = uvAdvice;
  
  // 5. Humidity
  const hum = current.relative_humidity_2m;
  document.getElementById('humidity-val').textContent = `${hum}%`;
  
  // Comfort dewpoint approximation
  const temp = current.temperature_2m;
  const dewPoint = temp - ((100 - hum) / 5);
  let humDesc = '干燥舒适';
  if (hum > 50 && hum <= 70) humDesc = '适宜温润';
  else if (hum > 70) humDesc = '潮湿粘腻';
  document.getElementById('dew-point-val').textContent = `露点温度 ${dewPoint.toFixed(1)}°C | 空气${humDesc}`;
  
  // 6. Pressure & Visibility
  document.getElementById('barometer-val').textContent = `${Math.round(current.pressure_msl)} hPa`;
  // Open-Meteo current forecast does not give simple visibility, we fallback to static estimate based on relative humidity or PM10, or static value
  const visibilityEst = (100 - hum) * 0.2 + (current.cloud_cover > 50 ? 8 : 15);
  document.getElementById('visibility-val').textContent = `${visibilityEst.toFixed(1)} km`;
}

/* ==========================================================================
   5. SAVED CITIES OPERATIONS
   ========================================================================== */

/* Pin/Favorite current city */
function togglePinCity() {
  const currentCity = state.activeCity;
  const index = state.savedCities.findIndex(c => c.name === currentCity.name);
  
  if (index === -1) {
    // Add to saved cities
    state.savedCities.push({ ...currentCity, isLocal: false });
    localStorage.setItem('weather_saved_cities', JSON.stringify(state.savedCities));
    showToast(`已将 ${currentCity.name} 收藏至城市列表！`, 'favorite');
  } else {
    // Remove
    state.savedCities.splice(index, 1);
    localStorage.setItem('weather_saved_cities', JSON.stringify(state.savedCities));
    showToast(`已将 ${currentCity.name} 从收藏中移除。`, 'delete');
  }
  
  // Refresh UI states
  updateFavoriteIcons();
  loadSavedCities();
}

function updateFavoriteIcons() {
  const currentCity = state.activeCity;
  const isPinned = state.savedCities.some(c => c.name === currentCity.name);
  
  const heroPinIcon = document.getElementById('pin-icon');
  const fabIcon = document.getElementById('fab-icon');
  
  if (isPinned) {
    heroPinIcon.textContent = 'favorite';
    fabIcon.textContent = 'favorite';
    document.getElementById('global-fab').title = '取消收藏此城市';
  } else {
    heroPinIcon.textContent = 'favorite_border';
    fabIcon.textContent = 'favorite_border';
    document.getElementById('global-fab').title = '收藏此城市';
  }
}

/* Load saved cities lists, making small fetch calls to get real-time temperatures */
async function loadSavedCities() {
  const container = document.getElementById('saved-cities-list');
  container.innerHTML = '';
  
  if (state.savedCities.length === 0) {
    container.innerHTML = `
      <div class="cities-empty-state">
        <span class="material-symbols-outlined cities-empty-icon">location_off</span>
        <span class="cities-empty-text">尚无收藏城市，请利用上方搜索栏添加</span>
      </div>
    `;
    return;
  }
  
  // Show all cities in simple skeletons
  state.savedCities.forEach((city, index) => {
    const mockCard = `
      <div class="glass-card city-saved-card" id="saved-city-${index}" data-lat="${city.lat}" data-lon="${city.lon}" data-name="${city.name}">
        <div class="city-card-header">
          <div class="city-card-title">
            <span class="city-card-name">${city.name}</span>
            <span class="city-card-time">点击加载数据...</span>
          </div>
          <span class="material-symbols-outlined" style="font-size: 32px; color: var(--md-sys-color-primary);">filter_drama</span>
        </div>
      </div>
    `;
    container.insertAdjacentHTML('beforeend', mockCard);
    
    // Asynchronously fetch weather data for each card
    fetchSavedCityWeather(city, index);
  });
}

async function fetchSavedCityWeather(city, index) {
  const card = document.getElementById(`saved-city-${index}`);
  if (!card) return;
  
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) throw new Error();
    const data = await res.json();
    
    const current = data.current;
    const tempVal = formatTemp(current.temperature_2m);
    const decoded = WMO_MAP[current.weather_code] || { desc: '晴', icon: 'wb_sunny' };
    const maxTemp = formatTemp(data.daily.temperature_2m_max[0]);
    const minTemp = formatTemp(data.daily.temperature_2m_min[0]);
    
    const unitChar = state.settings.unit === 'F' ? '°F' : '°C';
    
    card.innerHTML = `
      <div class="city-card-header">
        <div class="city-card-title">
          <span class="city-card-name">${city.name}</span>
          <span class="city-card-time">${decoded.desc}</span>
        </div>
        <div class="city-card-temp-section">
          <span class="city-card-temp">${tempVal}</span>
          <span class="city-card-unit">${unitChar}</span>
        </div>
      </div>
      <div class="city-card-bottom">
        <div class="city-card-condition">
          <span class="material-symbols-outlined" style="color: var(--weather-tint); font-size: 20px;">${decoded.icon}</span>
          <span>当前天气</span>
        </div>
        <span class="city-card-range">最高 ${maxTemp}° / 最低 ${minTemp}°</span>
      </div>
      <div class="city-card-actions">
        <button class="city-action-btn delete-saved-city-btn" data-index="${index}" title="删除城市">
          <span class="material-symbols-outlined" style="font-size: 18px;">delete</span>
        </button>
      </div>
    `;
    
    // Add Click listener to switch city
    card.addEventListener('click', (e) => {
      // If clicking delete button, don't switch
      if (e.target.closest('.delete-saved-city-btn')) return;
      loadCityWeather(city.lat, city.lon, city.name, city.isLocal);
    });
    
    // Add delete listener
    card.querySelector('.delete-saved-city-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      state.savedCities.splice(index, 1);
      localStorage.setItem('weather_saved_cities', JSON.stringify(state.savedCities));
      showToast(`已成功将 ${city.name} 移除。`, 'delete');
      loadSavedCities();
      updateFavoriteIcons();
    });
    
  } catch (err) {
    card.querySelector('.city-card-time').textContent = '加载失败';
  }
}

/* ==========================================================================
   6. AUTOCOMPLETE CITY SEARCH & DEBOUNCING
   ========================================================================== */
async function searchCity(query) {
  const dropdown = document.getElementById('autocomplete-list');
  if (!query || query.trim().length < 2) {
    dropdown.style.display = 'none';
    return;
  }
  
  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=zh&format=json`;
    const res = await fetch(url);
    if (!res.ok) throw new Error();
    const data = await res.json();
    
    dropdown.innerHTML = '';
    
    if (!data.results || data.results.length === 0) {
      dropdown.innerHTML = `
        <div class="suggestion-item" style="cursor: default;">
          <span class="material-symbols-outlined">info</span>
          <div class="suggestion-text">
            <span class="suggestion-city">未找到相关城市</span>
          </div>
        </div>
      `;
      dropdown.style.display = 'flex';
      return;
    }
    
    data.results.forEach(city => {
      const admin = [city.admin1, city.country].filter(Boolean).join(', ');
      const item = `
        <div class="suggestion-item" data-lat="${city.latitude}" data-lon="${city.longitude}" data-name="${city.name}">
          <span class="material-symbols-outlined">location_on</span>
          <div class="suggestion-text">
            <span class="suggestion-city">${city.name}</span>
            <span class="suggestion-admin">${admin}</span>
          </div>
        </div>
      `;
      dropdown.insertAdjacentHTML('beforeend', item);
    });
    
    dropdown.style.display = 'flex';
    
    // Setup selection listeners
    dropdown.querySelectorAll('.suggestion-item').forEach(item => {
      item.addEventListener('click', () => {
        const lat = parseFloat(item.dataset.lat);
        const lon = parseFloat(item.dataset.lon);
        const name = item.dataset.name;
        
        loadCityWeather(lat, lon, name, false);
        
        // Reset Search Input & Dropdown
        document.getElementById('search-input').value = '';
        dropdown.style.display = 'none';
      });
    });
    
  } catch (err) {
    console.error('搜索城市发生错误', err);
  }
}

/* ==========================================================================
   7. NAVIGATION SYSTEM & PANEL SWITCH
   ========================================================================== */
function switchView(viewName) {
  // Update navs
  document.querySelectorAll('.nav-item').forEach(item => {
    if (item.dataset.view === viewName) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });
  
  // Hide all panels, show targeted
  document.querySelectorAll('.view-panel').forEach(panel => {
    panel.classList.remove('active');
  });
  
  const targetPanel = document.getElementById(`${viewName}-panel`);
  if (targetPanel) {
    targetPanel.classList.add('active');
  }
  
  // Special action: refresh saved list
  if (viewName === 'cities') {
    loadSavedCities();
  }
}

function initNavigation() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const view = item.dataset.view;
      switchView(view);
      
      // Update hash in URL quietly
      history.pushState(null, '', `#${view}`);
    });
  });
  
  // Parse hash routing on startup
  const hash = window.location.hash.substring(1);
  if (['forecast', 'cities', 'settings'].includes(hash)) {
    switchView(hash);
  }
}

/* ==========================================================================
   8. GEOLOCATION SYSTEM
   ========================================================================== */
async function autoDetectLocation() {
  showLoader('正在基于 IP 解析您所在的城市定位...');
  
  try {
    // 1. Fetch IP Geolocation via FreeIPAPI (Keyless, Secure, High-performance)
    const res = await fetch('https://freeipapi.com/api/json');
    if (!res.ok) throw new Error('IP Geolocation request failed');
    const ipData = await res.json();
    
    const lat = ipData.latitude;
    const lon = ipData.longitude;
    let cityName = ipData.cityName || '当前位置';
    
    // 2. Perform Chinese Reverse Geocoding to get highly accurate Chinese city name
    try {
      const geocodeUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=zh`;
      const geoRes = await fetch(geocodeUrl);
      if (geoRes.ok) {
        const geoData = await geoRes.json();
        let localizedName = geoData.city || geoData.locality || geoData.principalSubdivision;
        if (localizedName) {
          cityName = localizedName.replace(/[区县市省]$/, '');
        }
      }
    } catch (geoErr) {
      console.warn('Reverse geocode fallback to IP city name:', cityName);
    }
    
    showToast(`自动定位到：${cityName}`, 'done');
    loadCityWeather(lat, lon, cityName, true);
  } catch (err) {
    console.error('IP Geolocation System Error:', err);
    showToast('IP定位解析失败，已加载默认城市。', 'warning');
    // Load default active city (Beijing)
    loadCityWeather(state.activeCity.lat, state.activeCity.lon, state.activeCity.name, false);
  }
}

/* ==========================================================================
   9. USER INTERACTIVE SYSTEMS SETUP (LISTENERS)
   ========================================================================== */
function setupEventListeners() {
  
  // A. Search Input autocompletes with 300ms Debouncing
  const searchInput = document.getElementById('search-input');
  searchInput.addEventListener('input', (e) => {
    clearTimeout(state.debouncerTimer);
    const query = e.target.value;
    state.debouncerTimer = setTimeout(() => {
      searchCity(query);
    }, 300);
  });
  
  // Close suggestion dropdown if clicking outside
  document.addEventListener('click', (e) => {
    const searchBar = document.querySelector('.search-container');
    const dropdown = document.getElementById('autocomplete-list');
    if (!searchBar.contains(e.target)) {
      dropdown.style.display = 'none';
    }
  });
  
  // B. Manual Geolocation Button
  document.getElementById('location-btn').addEventListener('click', () => {
    autoDetectLocation();
  });
  
  // C. Heart Pins (Hero Card favorite, Bottom global FAB)
  document.getElementById('pin-city-btn').addEventListener('click', () => {
    togglePinCity();
  });
  document.getElementById('global-fab').addEventListener('click', () => {
    togglePinCity();
  });
  
  // D. Quick Action: Add current city on Saved Panel
  document.getElementById('add-current-city-nav').addEventListener('click', () => {
    togglePinCity();
  });
  
  // E. Dynamic Deep Light / Dark Mode Manual Toggle Button (header)
  document.getElementById('theme-btn').addEventListener('click', () => {
    state.settings.darkMode = !state.settings.darkMode;
    localStorage.setItem('weather_settings', JSON.stringify(state.settings));
    
    // Toggle switch in settings panel too
    document.getElementById('dark-mode-switch').checked = state.settings.darkMode;
    
    // Refresh weather card theme classes
    updateHeroWeatherCard();
    
    // Toggle theme button icon symbol
    const themeIcon = document.getElementById('theme-icon');
    themeIcon.textContent = state.settings.darkMode ? 'dark_mode' : 'light_mode';
    showToast(state.settings.darkMode ? '已切换至深色护眼模式' : '已切换至高亮明艳模式', 'done');
  });

  // F. Settings Toggle: Units Celsius vs Fahrenheit
  const cBtn = document.getElementById('unit-c-btn');
  const fBtn = document.getElementById('unit-f-btn');
  
  cBtn.addEventListener('click', () => {
    if (state.settings.unit === 'C') return;
    state.settings.unit = 'C';
    cBtn.classList.add('active');
    fBtn.classList.remove('active');
    localStorage.setItem('weather_settings', JSON.stringify(state.settings));
    
    // Reload UI temp numbers
    updateHeroWeatherCard();
    updateHourlyForecast();
    updateWeeklyForecast();
    loadSavedCities();
    showToast('温度显示已切换至摄氏度', 'thermostat');
  });
  
  fBtn.addEventListener('click', () => {
    if (state.settings.unit === 'F') return;
    state.settings.unit = 'F';
    fBtn.classList.add('active');
    cBtn.classList.remove('active');
    localStorage.setItem('weather_settings', JSON.stringify(state.settings));
    
    // Reload UI
    updateHeroWeatherCard();
    updateHourlyForecast();
    updateWeeklyForecast();
    loadSavedCities();
    showToast('温度显示已切换至华氏度', 'thermostat');
  });
  
  // G. Settings Switch: Dark Mode toggle
  const dmSwitch = document.getElementById('dark-mode-switch');
  dmSwitch.addEventListener('change', (e) => {
    state.settings.darkMode = e.target.checked;
    localStorage.setItem('weather_settings', JSON.stringify(state.settings));
    
    updateHeroWeatherCard();
    
    const themeIcon = document.getElementById('theme-icon');
    themeIcon.textContent = state.settings.darkMode ? 'dark_mode' : 'light_mode';
    showToast(state.settings.darkMode ? '已开启深色主题' : '已开启浅色主题', 'done');
  });
  
  // H. Settings Switch: Auto Geolocation on Startup
  const agSwitch = document.getElementById('auto-locate-switch');
  agSwitch.addEventListener('change', (e) => {
    state.settings.autoLocate = e.target.checked;
    localStorage.setItem('weather_settings', JSON.stringify(state.settings));
    showToast(state.settings.autoLocate ? '已开机自动获取定位' : '已关闭自动定位更新', 'done');
  });
  
  // I. Settings: Reset System Factory Data
  document.getElementById('reset-app-btn').addEventListener('click', () => {
    if (confirm('确定要重置所有本地数据并重新加载吗？这将清空您已保存的城市。')) {
      localStorage.clear();
      showToast('系统已恢复至默认设置。正在重新载入...', 'restart_alt');
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    }
  });

  // J. MD3 Standard click ripple interactive micro-animations
  document.addEventListener('click', (e) => {
    const target = e.target.closest('.icon-btn, .nav-item, .segmented-btn, .hourly-item, .weekly-row, .city-action-btn, .fab');
    if (!target) return;
    
    // Create ripple circle
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    
    const computedStyle = window.getComputedStyle(target);
    if (computedStyle.position === 'static') {
      target.style.position = 'relative';
    }
    target.style.overflow = 'hidden';
    target.appendChild(ripple);
    
    setTimeout(() => {
      ripple.remove();
    }, 600);
  });

  // K. Premium Drag-to-Scroll for 24h Hourly Forecast
  const hourlyList = document.getElementById('hourly-list');
  if (hourlyList) {
    let isDown = false;
    let startX;
    let scrollLeft;
    let hasMoved = false;

    hourlyList.addEventListener('mousedown', (e) => {
      isDown = true;
      hasMoved = false;
      hourlyList.classList.add('grabbing');
      startX = e.pageX - hourlyList.offsetLeft;
      scrollLeft = hourlyList.scrollLeft;
    });

    hourlyList.addEventListener('mouseleave', () => {
      isDown = false;
      hourlyList.classList.remove('grabbing');
    });

    hourlyList.addEventListener('mouseup', () => {
      isDown = false;
      hourlyList.classList.remove('grabbing');
    });

    hourlyList.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      const x = e.pageX - hourlyList.offsetLeft;
      const walk = (x - startX) * 1.5; // Scroll speed multiplier
      if (Math.abs(x - startX) > 5) {
        hasMoved = true;
        e.preventDefault();
      }
      hourlyList.scrollLeft = scrollLeft - walk;
    });

    // Intercept clicks during dragging to prevent accidental ripple animations
    hourlyList.addEventListener('click', (e) => {
      if (hasMoved) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }
}

/* Sync settings switch check indicators */
function syncSettingsUI() {
  document.getElementById('dark-mode-switch').checked = state.settings.darkMode;
  document.getElementById('auto-locate-switch').checked = state.settings.autoLocate;
  
  const themeIcon = document.getElementById('theme-icon');
  themeIcon.textContent = state.settings.darkMode ? 'dark_mode' : 'light_mode';
  
  const cBtn = document.getElementById('unit-c-btn');
  const fBtn = document.getElementById('unit-f-btn');
  if (state.settings.unit === 'F') {
    fBtn.classList.add('active');
    cBtn.classList.remove('active');
  } else {
    cBtn.classList.add('active');
    fBtn.classList.remove('active');
  }
}

/* ==========================================================================
   10. MAIN SYSTEM STARTUP / INITIALIZATION
   ========================================================================== */
window.addEventListener('DOMContentLoaded', () => {
  // 1. Fetch Local Data
  loadLocalStorage();
  
  // 2. Sync UI state of switches
  syncSettingsUI();
  
  // 3. Bind Navigation & Listeners
  initNavigation();
  setupEventListeners();
  
  // 4. Load Initial Weather Forecast
  if (state.settings.autoLocate) {
    autoDetectLocation();
  } else {
    // If autolocate off, fetch default activeCity
    loadCityWeather(state.activeCity.lat, state.activeCity.lon, state.activeCity.name, false);
  }
  
  // 5. Preload saved list in backgrounds
  loadSavedCities();
});
