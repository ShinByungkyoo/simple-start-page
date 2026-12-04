(() => {
  'use strict';

  const STORAGE_KEY = 'startpage_state_v1';

  const SEARCH_ENGINES = {
    google: {
      name: 'Google',
      url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`
    },
    naver: {
      name: 'Naver',
      url: (q) => `https://search.naver.com/search.naver?query=${encodeURIComponent(q)}`
    },
    youtube: {
      name: 'YouTube',
      url: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`
    },
    github: {
      name: 'GitHub',
      url: (q) => `https://github.com/search?q=${encodeURIComponent(q)}`
    }
  };

  const VALID_BGS = ['default', 'gradient', 'cyan', 'mono'];

  const DEFAULT_BOOKMARKS = [
    { id: 'bm-1', title: 'Google', url: 'https://www.google.com' },
    { id: 'bm-2', title: 'Naver', url: 'https://www.naver.com' },
    { id: 'bm-3', title: 'YouTube', url: 'https://www.youtube.com' },
    { id: 'bm-4', title: 'GitHub', url: 'https://github.com' }
  ];

  const DAYS_KO = ['일', '월', '화', '수', '목', '금', '토'];

  // DOM Elements
  const clockTimeEl = document.getElementById('clockTime');
  const clockSecondsEl = document.getElementById('clockSeconds');
  const dateTextEl = document.getElementById('dateText');
  const greetingTextEl = document.getElementById('greetingText');

  const weatherIconEl = document.getElementById('weatherIcon');
  const weatherTempEl = document.getElementById('weatherTemp');
  const weatherMetaEl = document.getElementById('weatherMeta');
  const weatherRefreshBtn = document.getElementById('weatherRefreshBtn');

  const searchForm = document.getElementById('searchForm');
  const engineSelect = document.getElementById('engineSelect');
  const searchInput = document.getElementById('searchInput');

  const bookmarksGrid = document.getElementById('bookmarksGrid');

  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const sunIcon = document.getElementById('sunIcon');
  const moonIcon = document.getElementById('moonIcon');

  const todoToggleBtn = document.getElementById('todoToggleBtn');
  const todoDrawer = document.getElementById('todoDrawer');
  const todoCloseBtn = document.getElementById('todoCloseBtn');
  const todoForm = document.getElementById('todoForm');
  const todoInput = document.getElementById('todoInput');
  const todoList = document.getElementById('todoList');
  const todoEmpty = document.getElementById('todoEmpty');
  const todoBadge = document.getElementById('todoBadge');

  const chatToggleBtn = document.getElementById('chatToggleBtn');
  const chatPanel = document.getElementById('chatPanel');
  const chatCloseBtn = document.getElementById('chatCloseBtn');
  const chatClearBtn = document.getElementById('chatClearBtn');
  const chatModelBadge = document.getElementById('chatModelBadge');
  const chatMessagesEl = document.getElementById('chatMessages');
  const chatQuickPrompts = document.getElementById('chatQuickPrompts');
  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');
  const chatSendBtn = document.getElementById('chatSendBtn');

  const modalBackdrop = document.getElementById('modalBackdrop');

  const bookmarkModal = document.getElementById('bookmarkModal');
  const bookmarkModalTitle = document.getElementById('bookmarkModalTitle');
  const bookmarkForm = document.getElementById('bookmarkForm');
  const bookmarkIdInput = document.getElementById('bookmarkId');
  const bookmarkTitleInput = document.getElementById('bookmarkTitle');
  const bookmarkUrlInput = document.getElementById('bookmarkUrl');
  const bookmarkErrorEl = document.getElementById('bookmarkError');
  const deleteBookmarkBtn = document.getElementById('deleteBookmarkBtn');

  const settingsBtn = document.getElementById('settingsBtn');
  const settingsModal = document.getElementById('settingsModal');
  const userNameInput = document.getElementById('userNameInput');
  const weatherCityInput = document.getElementById('weatherCityInput');
  const bgPresets = document.getElementById('bgPresets');
  const exportBtn = document.getElementById('exportBtn');
  const importBtn = document.getElementById('importBtn');
  const importFileInput = document.getElementById('importFileInput');
  const settingsStatusEl = document.getElementById('settingsStatus');

  // State Management
  function createDefaultState() {
    return {
      theme: 'dark',
      bg: 'default',
      userName: '',
      weatherCity: '',
      searchEngine: 'google',
      bookmarks: DEFAULT_BOOKMARKS.map((item) => ({ ...item })),
      todos: []
    };
  }

  function normalizeUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return null;

    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      const parsed = new URL(withProtocol);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return null;
      }
      if (!parsed.hostname || !parsed.hostname.includes('.')) {
        // Allow localhost as an exception
        if (parsed.hostname !== 'localhost') {
          return null;
        }
      }
      return parsed.href;
    } catch {
      return null;
    }
  }

  function sanitizeState(raw) {
    const fallback = createDefaultState();
    if (!raw || typeof raw !== 'object') return fallback;

    const theme = raw.theme === 'dark' || raw.theme === 'light' ? raw.theme : fallback.theme;
    const bg = VALID_BGS.includes(raw.bg) ? raw.bg : 'default';
    const userName = typeof raw.userName === 'string' ? raw.userName.trim().slice(0, 20) : '';
    const weatherCity = typeof raw.weatherCity === 'string' ? raw.weatherCity.trim().slice(0, 60) : '';
    const searchEngine = Object.prototype.hasOwnProperty.call(SEARCH_ENGINES, raw.searchEngine)
      ? raw.searchEngine
      : 'google';

    let bookmarks = fallback.bookmarks;
    if (Array.isArray(raw.bookmarks)) {
      bookmarks = raw.bookmarks
        .map((b, idx) => {
          if (!b || typeof b !== 'object') return null;
          const title = typeof b.title === 'string' ? b.title.trim().slice(0, 40) : '';
          const url = normalizeUrl(b.url);
          if (!title || !url) return null;
          const id = typeof b.id === 'string' && b.id ? b.id : `bm-${Date.now()}-${idx}`;
          return { id, title, url };
        })
        .filter(Boolean);
    }

    let todos = [];
    if (Array.isArray(raw.todos)) {
      todos = raw.todos
        .map((t, idx) => {
          if (!t || typeof t !== 'object') return null;
          const text = typeof t.text === 'string' ? t.text.trim().slice(0, 120) : '';
          if (!text) return null;
          const id = typeof t.id === 'string' && t.id ? t.id : `td-${Date.now()}-${idx}`;
          return { id, text, done: Boolean(t.done) };
        })
        .filter(Boolean);
    }

    return { theme, bg, userName, weatherCity, searchEngine, bookmarks, todos };
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return createDefaultState();
      return sanitizeState(JSON.parse(saved));
    } catch {
      return createDefaultState();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }

  // Clock & Greeting
  function getGreeting(hour) {
    if (hour >= 5 && hour < 12) return '좋은 아침입니다';
    if (hour >= 12 && hour < 18) return '좋은 오후입니다';
    if (hour >= 18 && hour < 22) return '좋은 저녁입니다';
    return '편안한 밤 되세요';
  }

  function updateClock() {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    clockTimeEl.textContent = `${hours}:${minutes}`;
    clockTimeEl.setAttribute('datetime', now.toISOString());
    clockSecondsEl.textContent = seconds;

    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const weekday = DAYS_KO[now.getDay()];
    dateTextEl.textContent = `${year}.${String(month).padStart(2, '0')}.${String(day).padStart(2, '0')} (${weekday})`;
    const yearStampEl = document.getElementById('yearStamp');
    if (yearStampEl) yearStampEl.textContent = String(year);

    const baseGreeting = getGreeting(now.getHours());
    greetingTextEl.textContent = state.userName
      ? `${baseGreeting}, ${state.userName}님.`
      : `${baseGreeting}.`;
  }

  // Real-time Weather (via secure local proxy /api/weather)
  const DEFAULT_WEATHER_CITY = 'Seoul';
  const WEATHER_REFRESH_MS = 10 * 60 * 1000; // 10 minutes
  let weatherLoading = false;
  let weatherCityTimer = null;

  function setWeatherMessage(message) {
    weatherIconEl.hidden = true;
    weatherTempEl.hidden = true;
    weatherMetaEl.textContent = message;
  }

  function getBrowserCoords() {
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude
          });
        },
        () => resolve(null),
        { timeout: 4000, maximumAge: 10 * 60 * 1000 }
      );
    });
  }

  function renderWeatherData(data) {
    const temp = data && data.main && typeof data.main.temp === 'number'
      ? Math.round(data.main.temp)
      : null;
    const feelsLike = data && data.main && typeof data.main.feels_like === 'number'
      ? Math.round(data.main.feels_like)
      : null;
    const humidity = data && data.main && typeof data.main.humidity === 'number'
      ? Math.round(data.main.humidity)
      : null;
    const condition = data && Array.isArray(data.weather) && data.weather[0]
      ? data.weather[0]
      : null;
    const cityName = (data && data.name) || state.weatherCity || DEFAULT_WEATHER_CITY;

    if (temp === null) {
      setWeatherMessage('날씨 정보를 표시할 수 없습니다.');
      return;
    }

    if (condition && condition.icon) {
      weatherIconEl.src = `https://openweathermap.org/img/wn/${encodeURIComponent(condition.icon)}@2x.png`;
      weatherIconEl.alt = condition.description || '날씨 아이콘';
      weatherIconEl.hidden = false;
    } else {
      weatherIconEl.hidden = true;
    }

    weatherTempEl.textContent = `${temp}°C`;
    weatherTempEl.hidden = false;

    const parts = [cityName];
    if (condition && condition.description) parts.push(condition.description);
    if (feelsLike !== null) parts.push(`체감 ${feelsLike}°`);
    if (humidity !== null) parts.push(`습도 ${humidity}%`);

    weatherMetaEl.textContent = parts.join(' · ');
  }

  async function updateWeather() {
    if (weatherLoading) return;

    weatherLoading = true;
    weatherRefreshBtn.classList.add('is-loading');
    weatherRefreshBtn.disabled = true;

    try {
      const params = new URLSearchParams({ units: 'metric', lang: 'kr' });
      const customCity = (state.weatherCity || '').trim();

      if (customCity) {
        params.set('q', customCity);
      } else {
        const coords = await getBrowserCoords();
        if (coords) {
          params.set('lat', String(coords.lat));
          params.set('lon', String(coords.lon));
        } else {
          params.set('q', DEFAULT_WEATHER_CITY);
        }
      }

      const apiBase = window.location.protocol === 'file:' ? 'http://127.0.0.1:3000' : '';
      const response = await fetch(`${apiBase}/api/weather?${params.toString()}`, {
        headers: { Accept: 'application/json' }
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok) {
        if (response.status === 404) {
          setWeatherMessage('도시를 찾을 수 없습니다 (설정에서 변경)');
        } else if (response.status === 502) {
          setWeatherMessage('OpenWeather API 키 인증 대기 중');
        } else {
          setWeatherMessage((payload && payload.error) || '날씨 정보를 불러오지 못했습니다.');
        }
        return;
      }

      renderWeatherData(payload);
    } catch {
      setWeatherMessage('날씨 서버에 연결할 수 없습니다.');
    } finally {
      weatherLoading = false;
      weatherRefreshBtn.classList.remove('is-loading');
      weatherRefreshBtn.disabled = false;
    }
  }

  weatherRefreshBtn.addEventListener('click', () => {
    updateWeather();
  });

  // Theme & Background
  function applyAppearance() {
    document.body.dataset.theme = state.theme;
    document.body.dataset.bg = state.bg;

    const isDark = state.theme === 'dark';
    sunIcon.hidden = !isDark;
    moonIcon.hidden = isDark;
    themeToggleBtn.setAttribute(
      'aria-label',
      isDark ? '라이트 모드로 전환' : '다크 모드로 전환'
    );
    themeToggleBtn.title = isDark ? '라이트 모드로 전환' : '다크 모드로 전환';

    const swatches = bgPresets.querySelectorAll('.bg-swatch');
    swatches.forEach((btn) => {
      const selected = btn.dataset.bgValue === state.bg;
      btn.setAttribute('aria-checked', String(selected));
    });
  }

  // Search
  function applySearchEngine() {
    engineSelect.value = state.searchEngine;
  }

  searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = searchInput.value.trim();
    if (!query) {
      searchInput.focus();
      return;
    }
    const engine = SEARCH_ENGINES[state.searchEngine] || SEARCH_ENGINES.google;
    window.location.href = engine.url(query);
  });

  engineSelect.addEventListener('change', () => {
    if (Object.prototype.hasOwnProperty.call(SEARCH_ENGINES, engineSelect.value)) {
      state.searchEngine = engineSelect.value;
      saveState();
    }
    searchInput.focus();
  });

  // Bookmarks
  function createEditIconSvg() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const path1 = document.createElementNS(svgNS, 'path');
    path1.setAttribute('d', 'M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7');
    const path2 = document.createElementNS(svgNS, 'path');
    path2.setAttribute('d', 'M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z');

    svg.appendChild(path1);
    svg.appendChild(path2);
    return svg;
  }

  function renderBookmarks() {
    bookmarksGrid.textContent = '';

    state.bookmarks.forEach((bm, index) => {
      const card = document.createElement('a');
      card.className = 'bookmark-card';
      card.href = bm.url;
      card.rel = 'noopener noreferrer';

      const idxEl = document.createElement('span');
      idxEl.className = 'bookmark-index';
      idxEl.textContent = String(index + 1).padStart(2, '0');

      const iconWrap = document.createElement('div');
      iconWrap.className = 'bookmark-icon-wrap';

      const fallbackLetter = bm.title.charAt(0).toUpperCase() || '?';
      let hostname = '';
      try {
        hostname = new URL(bm.url).hostname;
      } catch {
        hostname = '';
      }

      if (hostname) {
        const img = document.createElement('img');
        img.src = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
        img.alt = '';
        img.loading = 'lazy';
        img.addEventListener('error', () => {
          iconWrap.textContent = fallbackLetter;
        });
        iconWrap.appendChild(img);
      } else {
        iconWrap.textContent = fallbackLetter;
      }

      const titleEl = document.createElement('span');
      titleEl.className = 'bookmark-title';
      titleEl.textContent = bm.title;

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'bookmark-edit-btn';
      editBtn.setAttribute('aria-label', `${bm.title} 수정`);
      editBtn.title = '수정';
      editBtn.appendChild(createEditIconSvg());
      editBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openBookmarkModal(bm);
      });

      card.appendChild(idxEl);
      card.appendChild(iconWrap);
      card.appendChild(titleEl);
      card.appendChild(editBtn);
      bookmarksGrid.appendChild(card);
    });

    // Add Bookmark Card
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'bookmark-card bookmark-add-card';
    addBtn.setAttribute('aria-label', '바로가기 추가');

    const addIcon = document.createElement('div');
    addIcon.className = 'bookmark-icon-wrap';
    addIcon.textContent = '+';

    const addLabel = document.createElement('span');
    addLabel.className = 'bookmark-title';
    addLabel.textContent = 'ADD';

    addBtn.appendChild(addIcon);
    addBtn.appendChild(addLabel);
    addBtn.addEventListener('click', () => openBookmarkModal(null));
    bookmarksGrid.appendChild(addBtn);
  }

  // Modal Helpers
  function closeAllOverlays() {
    bookmarkModal.hidden = true;
    settingsModal.hidden = true;
    todoDrawer.hidden = true;
    todoToggleBtn.setAttribute('aria-expanded', 'false');
    modalBackdrop.hidden = true;
  }

  function openBookmarkModal(bookmark) {
    closeAllOverlays();
    bookmarkErrorEl.hidden = true;
    bookmarkErrorEl.textContent = '';

    if (bookmark) {
      bookmarkModalTitle.textContent = '바로가기 수정';
      bookmarkIdInput.value = bookmark.id;
      bookmarkTitleInput.value = bookmark.title;
      bookmarkUrlInput.value = bookmark.url;
      deleteBookmarkBtn.hidden = false;
    } else {
      bookmarkModalTitle.textContent = '바로가기 추가';
      bookmarkIdInput.value = '';
      bookmarkTitleInput.value = '';
      bookmarkUrlInput.value = '';
      deleteBookmarkBtn.hidden = true;
    }

    modalBackdrop.hidden = false;
    bookmarkModal.hidden = false;
    bookmarkTitleInput.focus();
  }

  bookmarkForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = bookmarkTitleInput.value.trim();
    const normalizedUrl = normalizeUrl(bookmarkUrlInput.value);

    if (!title) {
      bookmarkErrorEl.textContent = '사이트 이름을 입력해주세요.';
      bookmarkErrorEl.hidden = false;
      bookmarkTitleInput.focus();
      return;
    }

    if (!normalizedUrl) {
      bookmarkErrorEl.textContent = '올바른 URL을 입력해주세요. (예: https://example.com)';
      bookmarkErrorEl.hidden = false;
      bookmarkUrlInput.focus();
      return;
    }

    const existingId = bookmarkIdInput.value;
    if (existingId) {
      const target = state.bookmarks.find((b) => b.id === existingId);
      if (target) {
        target.title = title;
        target.url = normalizedUrl;
      }
    } else {
      state.bookmarks.push({
        id: `bm-${Date.now()}`,
        title,
        url: normalizedUrl
      });
    }

    saveState();
    renderBookmarks();
    closeAllOverlays();
  });

  deleteBookmarkBtn.addEventListener('click', () => {
    const existingId = bookmarkIdInput.value;
    if (!existingId) return;
    state.bookmarks = state.bookmarks.filter((b) => b.id !== existingId);
    saveState();
    renderBookmarks();
    closeAllOverlays();
  });

  // To-do Drawer
  function renderTodos() {
    todoList.textContent = '';
    const remaining = state.todos.filter((t) => !t.done).length;
    todoBadge.textContent = String(remaining);
    todoBadge.hidden = remaining === 0;
    todoEmpty.hidden = state.todos.length > 0;

    state.todos.forEach((todo) => {
      const li = document.createElement('li');
      li.className = todo.done ? 'todo-item done' : 'todo-item';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = todo.done;
      checkbox.setAttribute('aria-label', `${todo.text} 완료 표시`);
      checkbox.addEventListener('change', () => {
        todo.done = checkbox.checked;
        saveState();
        renderTodos();
      });

      const span = document.createElement('span');
      span.className = 'todo-text';
      span.textContent = todo.text;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'todo-delete';
      delBtn.setAttribute('aria-label', `${todo.text} 삭제`);
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        state.todos = state.todos.filter((t) => t.id !== todo.id);
        saveState();
        renderTodos();
      });

      li.appendChild(checkbox);
      li.appendChild(span);
      li.appendChild(delBtn);
      todoList.appendChild(li);
    });
  }

  todoToggleBtn.addEventListener('click', () => {
    const isOpening = todoDrawer.hidden;
    closeAllOverlays();
    if (isOpening) {
      modalBackdrop.hidden = false;
      todoDrawer.hidden = false;
      todoToggleBtn.setAttribute('aria-expanded', 'true');
      todoInput.focus();
    }
  });

  todoCloseBtn.addEventListener('click', closeAllOverlays);

  todoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = todoInput.value.trim();
    if (!text) return;

    state.todos.unshift({
      id: `td-${Date.now()}`,
      text,
      done: false
    });
    todoInput.value = '';
    saveState();
    renderTodos();
  });

  // Settings Modal
  settingsBtn.addEventListener('click', () => {
    closeAllOverlays();
    userNameInput.value = state.userName;
    weatherCityInput.value = state.weatherCity;
    settingsStatusEl.hidden = true;
    settingsStatusEl.textContent = '';
    applyAppearance();
    modalBackdrop.hidden = false;
    settingsModal.hidden = false;
    userNameInput.focus();
  });

  userNameInput.addEventListener('input', () => {
    state.userName = userNameInput.value.trim().slice(0, 20);
    saveState();
    updateClock();
  });

  weatherCityInput.addEventListener('input', () => {
    state.weatherCity = weatherCityInput.value.trim().slice(0, 60);
    saveState();
    clearTimeout(weatherCityTimer);
    weatherCityTimer = setTimeout(() => {
      updateWeather();
    }, 600);
  });

  bgPresets.addEventListener('click', (e) => {
    const btn = e.target.closest('.bg-swatch');
    if (!btn) return;
    const bgVal = btn.dataset.bgValue;
    if (VALID_BGS.includes(bgVal)) {
      state.bg = bgVal;
      saveState();
      applyAppearance();
    }
  });

  exportBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    a.href = url;
    a.download = `startpage-backup-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    settingsStatusEl.textContent = '설정 파일을 내보냈습니다.';
    settingsStatusEl.hidden = false;
  });

  importBtn.addEventListener('click', () => {
    importFileInput.value = '';
    importFileInput.click();
  });

  importFileInput.addEventListener('change', () => {
    const file = importFileInput.files && importFileInput.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        state = sanitizeState(parsed);
        saveState();
        applyAppearance();
        applySearchEngine();
        updateClock();
        renderBookmarks();
        renderTodos();
        userNameInput.value = state.userName;
        weatherCityInput.value = state.weatherCity;
        updateWeather();
        settingsStatusEl.textContent = '설정을 성공적으로 불러왔습니다.';
        settingsStatusEl.hidden = false;
      } catch {
        settingsStatusEl.textContent = '올바른 JSON 백업 파일이 아닙니다.';
        settingsStatusEl.hidden = false;
      }
    };
    reader.readAsText(file);
  });

  // Theme Toggle
  themeToggleBtn.addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyAppearance();
  });

  // Close Buttons & Backdrop
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', closeAllOverlays);
  });

  modalBackdrop.addEventListener('click', closeAllOverlays);

  // Global Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllOverlays();
      return;
    }

    const activeTag = document.activeElement ? document.activeElement.tagName : '';
    const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
    const hasOpenOverlay = !bookmarkModal.hidden || !settingsModal.hidden || !todoDrawer.hidden;

    if (e.key === '/' && !isTyping && !hasOpenOverlay) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
  });

  // AI Chatbot (Right-side Panel via secure local proxy /api/chat)
  const CHAT_STORAGE_KEY = 'startpage_chat_v1';
  const CHAT_WELCOME_TEXT = '안녕하세요! 무엇을 도와드릴까요? 궁금한 점이나 오늘의 할 일을 편하게 물어보세요.';
  let chatHistory = [];
  let chatSending = false;

  function loadChatHistory() {
    try {
      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string' &&
            m.content.trim()
        )
        .slice(-30);
    } catch {
      return [];
    }
  }

  function saveChatHistory() {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatHistory.slice(-30)));
    } catch {
      // Ignore storage errors
    }
  }

  function setChatOpen(isOpen) {
    chatPanel.hidden = !isOpen;
    document.body.classList.toggle('chat-open', isOpen);
    chatToggleBtn.setAttribute('aria-expanded', String(isOpen));
    if (isOpen) {
      chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
    }
  }

  function formatModelBadge(modelId) {
    if (!modelId || typeof modelId !== 'string') return 'FREE';
    const raw = modelId.includes('/') ? modelId.split('/').pop() : modelId;
    return raw.replace(/:free$/i, '').replace(/-preview$/i, '').toUpperCase().slice(0, 18);
  }

  function createChatBubble(role, text, isError = false) {
    const div = document.createElement('div');
    if (isError) {
      div.className = 'chat-msg chat-msg-error';
    } else if (role === 'user') {
      div.className = 'chat-msg chat-msg-user';
    } else {
      div.className = 'chat-msg chat-msg-assistant';
    }
    div.textContent = text;
    return div;
  }

  function createTypingIndicator() {
    const wrap = document.createElement('div');
    wrap.className = 'chat-msg chat-msg-assistant chat-msg-typing';
    wrap.setAttribute('aria-label', '답변 생성 중');
    for (let i = 0; i < 3; i += 1) {
      const dot = document.createElement('span');
      dot.className = 'chat-dot';
      wrap.appendChild(dot);
    }
    return wrap;
  }

  function renderChatMessages() {
    chatMessagesEl.textContent = '';

    if (chatHistory.length === 0) {
      chatMessagesEl.appendChild(createChatBubble('assistant', CHAT_WELCOME_TEXT));
      chatQuickPrompts.hidden = false;
    } else {
      chatQuickPrompts.hidden = true;
      chatHistory.forEach((msg) => {
        chatMessagesEl.appendChild(createChatBubble(msg.role, msg.content));
      });
    }

    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  }

  function autoResizeChatInput() {
    chatInput.style.height = 'auto';
    chatInput.style.height = `${Math.min(chatInput.scrollHeight, 110)}px`;
  }

  async function sendChatMessage(rawText) {
    const text = String(rawText || '').trim();
    if (!text || chatSending) return;

    chatSending = true;
    chatSendBtn.disabled = true;
    chatInput.value = '';
    autoResizeChatInput();

    chatHistory.push({ role: 'user', content: text });
    saveChatHistory();
    renderChatMessages();

    const typingEl = createTypingIndicator();
    chatMessagesEl.appendChild(typingEl);
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;

    try {
      const apiBase = window.location.protocol === 'file:' ? 'http://127.0.0.1:3000' : '';
      const response = await fetch(`${apiBase}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          messages: chatHistory.slice(-16)
        })
      });

      const payload = await response.json().catch(() => null);
      typingEl.remove();

      if (!response.ok || !payload || !payload.reply) {
        const errMsg = (payload && payload.error) || '답변을 불러오지 못했습니다.';
        chatMessagesEl.appendChild(createChatBubble('assistant', errMsg, true));
        chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
        return;
      }

      if (payload.model) {
        chatModelBadge.textContent = formatModelBadge(payload.model);
        chatModelBadge.title = `현재 무료 모델: ${payload.model}`;
      }

      chatHistory.push({ role: 'assistant', content: payload.reply });
      saveChatHistory();
      renderChatMessages();
    } catch {
      typingEl.remove();
      chatMessagesEl.appendChild(
        createChatBubble('assistant', '챗봇 서버에 연결할 수 없습니다. 로컬 서버 상태를 확인해 주세요.', true)
      );
      chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
    } finally {
      chatSending = false;
      chatSendBtn.disabled = false;
      chatInput.focus();
    }
  }

  chatToggleBtn.addEventListener('click', () => {
    const nextOpen = chatPanel.hidden;
    setChatOpen(nextOpen);
    if (nextOpen) {
      chatInput.focus();
    }
  });

  chatCloseBtn.addEventListener('click', () => {
    setChatOpen(false);
  });

  chatClearBtn.addEventListener('click', () => {
    chatHistory = [];
    saveChatHistory();
    renderChatMessages();
    chatInput.focus();
  });

  chatQuickPrompts.addEventListener('click', (e) => {
    const chip = e.target.closest('.chat-chip');
    if (!chip) return;
    const prompt = chip.dataset.prompt;
    if (prompt) {
      sendChatMessage(prompt);
    }
  });

  chatInput.addEventListener('input', autoResizeChatInput);

  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendChatMessage(chatInput.value);
    }
  });

  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendChatMessage(chatInput.value);
  });

  // Initial Render
  applyAppearance();
  applySearchEngine();
  updateClock();
  renderBookmarks();
  renderTodos();
  updateWeather();
  chatHistory = loadChatHistory();
  renderChatMessages();
  setChatOpen(window.innerWidth >= 1120);
  setInterval(updateClock, 1000);
  setInterval(updateWeather, WEATHER_REFRESH_MS);
})();
