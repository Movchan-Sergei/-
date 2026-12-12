// ============================================================
// js/script.js — модалка Auth + каталог + статусы + фильтры
// ============================================================

import {
  collection, getDocs, query, where, doc, setDoc, deleteDoc
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

const db   = window.db;
const auth = window.auth;

// ============================================================
// ИНФО-ПЛАШКА НА ГЛАВНОЙ
// ============================================================
const infoOverlay = document.getElementById('info-overlay');
const closePopup  = document.getElementById('close-popup');
const closePopupBtn = document.getElementById('close-popup-btn');

// Показываем плашку через полсекунды после загрузки (только на главной)
if (infoOverlay && window.location.pathname.includes('index.html') || infoOverlay && window.location.pathname === '/' || infoOverlay && window.location.pathname.endsWith('/')) {
  setTimeout(() => {
    // Проверяем, не закрывал ли её пользователь в этой сессии
    if (!sessionStorage.getItem('infoClosed')) {
      infoOverlay.classList.add('active');
    }
  }, 500);
}

function hideInfoPopup() {
  infoOverlay.classList.remove('active');
  sessionStorage.setItem('infoClosed', 'true'); // Запоминаем, что закрыли
}

closePopup?.addEventListener('click', hideInfoPopup);
closePopupBtn?.addEventListener('click', hideInfoPopup);

// Закрытие по клику на темный фон
infoOverlay?.addEventListener('click', (e) => {
  if (e.target === infoOverlay) hideInfoPopup();
});

// ============================================================
// ТЁМНАЯ ТЕМА И ГАМБУРГЕР
// ============================================================
const themeToggle = document.getElementById('theme-toggle');
const hamburger   = document.getElementById('hamburger');
const navList     = document.getElementById('nav-list');

// Тёмная тема
const savedTheme = localStorage.getItem('theme');
if (savedTheme === 'dark') {
  document.documentElement.setAttribute('data-theme', 'dark');
  if (themeToggle) themeToggle.textContent = '☀️';
}

themeToggle?.addEventListener('click', () => {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  if (isDark) {
    document.documentElement.removeAttribute('data-theme');
    localStorage.setItem('theme', 'light');
    themeToggle.textContent = '🌙';
  } else {
    document.documentElement.setAttribute('data-theme', 'dark');
    localStorage.setItem('theme', 'dark');
    themeToggle.textContent = '☀️';
  }
});

// Гамбургер меню
hamburger?.addEventListener('click', () => {
  navList.classList.toggle('active');
  hamburger.textContent = navList.classList.contains('active') ? '✕' : '☰';
});

// ============================================================
// 1. МОДАЛКА АВТОРИЗАЦИИ
// ============================================================
const loginBtn        = document.getElementById('login-btn');
const authModal       = document.getElementById('auth-modal');
const modalClose      = document.getElementById('modal-close');
const userMenu        = document.getElementById('user-menu');
const userDisplayName = document.getElementById('user-display-name');
const logoutBtn       = document.getElementById('logout-btn');

loginBtn?.addEventListener('click', () => authModal.classList.add('active'));
modalClose?.addEventListener('click', () => authModal.classList.remove('active'));
authModal?.addEventListener('click', (e) => {
  if (e.target === authModal) authModal.classList.remove('active');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && authModal?.classList.contains('active')) {
    authModal.classList.remove('active');
  }
});

// ---------- Вкладки ----------
const tabs = document.querySelectorAll('.auth-tab');
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    const name = tab.getAttribute('data-tab');
    document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
    document.getElementById(name + '-form')?.classList.add('active');
  });
});

// ---------- Регистрация ----------
document.getElementById('register-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name     = document.getElementById('register-name').value.trim();
  const email    = document.getElementById('register-email').value.trim();
  const password = document.getElementById('register-password').value;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: name });
    alert('✅ Вы успешно зарегистрированы!');
    e.target.reset();
    authModal.classList.remove('active');
  } catch (err) {
    handleAuthError(err);
  }
});

// ---------- Вход ----------
document.getElementById('login-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
    alert('✅ Вы успешно вошли!');
    e.target.reset();
    authModal.classList.remove('active');
  } catch (err) {
    handleAuthError(err);
  }
});

// ---------- Выход ----------
logoutBtn?.addEventListener('click', async () => {
  try {
    await signOut(auth);
    alert('Вы вышли из аккаунта');
  } catch (err) {
    console.error('❌ Ошибка выхода:', err);
  }
});

// ---------- Ошибки Auth ----------
function handleAuthError(error) {
  const map = {
    'auth/email-already-in-use': '❌ Этот email уже используется',
    'auth/invalid-email':        '❌ Неверный формат email',
    'auth/weak-password':        '❌ Пароль слишком простой (мин. 6)',
    'auth/user-not-found':       '❌ Пользователь не найден',
    'auth/wrong-password':       '❌ Неверный пароль',
    'auth/invalid-credential':   '❌ Неверный email или пароль',
    'auth/unauthorized-domain':  '❌ Домен не разрешён в Firebase Auth'
  };
  alert(map[error.code] || '❌ Ошибка: ' + error.message);
}

// ============================================================
// 2. КАТАЛОГ И СТАТУСЫ
// ============================================================
const gamesContainer  = document.getElementById('games-container');
const recentContainer = document.getElementById('recent-games');

let allGames    = [];
let userEntries = {};
let currentUser = null;
let currentStatusFilter = 'all';

// ---------- Старт ----------
if (gamesContainer || recentContainer) {
  loadGames().then(() => {
    if (recentContainer) renderGames(getRecentGames(), recentContainer, false); // ← ИЗМЕНЕНО
    if (gamesContainer)  applyFilters();
  });
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;

  if (user) {
    if (loginBtn) loginBtn.style.display = 'none';
    if (userMenu) userMenu.style.display = 'flex';
    if (userDisplayName) userDisplayName.textContent = user.displayName || user.email.split('@')[0];
  } else {
    if (loginBtn) loginBtn.style.display = 'block';
    if (userMenu) userMenu.style.display = 'none';
  }

  const tabsEl = document.getElementById('my-status-tabs');
  if (tabsEl) tabsEl.style.display = user ? 'flex' : 'none';

  if (gamesContainer || recentContainer) {
    if (user) await loadUserEntries();
    else       userEntries = {};

    if (gamesContainer)  applyFilters();
    if (recentContainer) renderGames(getRecentGames(), recentContainer, false); // ← ИЗМЕНЕНО
  }
});

async function loadGames() {
  try {
    const snap = await getDocs(collection(db, 'games'));
    allGames = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    console.log('📚 Загружено игр:', allGames.length);
  } catch (err) {
    console.error('❌ Ошибка загрузки игр:', err);
  }
}

async function loadUserEntries() {
  try {
    const q = query(collection(db, 'entries'), where('userId', '==', currentUser.uid));
    const snap = await getDocs(q);
    userEntries = {};
    snap.forEach(d => {
      const data = d.data();
      userEntries[data.gameId] = { docId: d.id, ...data };
    });
  } catch (err) {
    console.error('❌ Ошибка загрузки отметок:', err);
    userEntries = {};
  }
}

async function setStatus(gameId, status) {
  if (!currentUser) {
    document.getElementById('auth-modal')?.classList.add('active');
    return;
  }

  const docId = `${currentUser.uid}_${gameId}`;
  const ref   = doc(db, 'entries', docId);

  try {
    if (userEntries[gameId]?.status === status) {
      await deleteDoc(ref);
      delete userEntries[gameId];
    } else {
      const data = { userId: currentUser.uid, gameId, status, updatedAt: new Date() };
      await setDoc(ref, data);
      userEntries[gameId] = { docId, ...data };
    }
    applyFilters();
  } catch (err) {
    console.error('❌ Ошибка сохранения статуса:', err);
    alert('Ошибка: ' + err.message);
  }
}

function getFilteredGames() {
  const searchText   = document.getElementById('search-input')?.value.toLowerCase().trim() || '';
  const genreFilter  = document.getElementById('genre-filter')?.value || '';
  const ratingFilter = parseFloat(document.getElementById('rating-filter')?.value) || 0;
  const sortFilter   = document.getElementById('sort-filter')?.value || 'default';

  let filtered = [...allGames];

  if (searchText) {
    filtered = filtered.filter(g =>
      (g.title || '').toLowerCase().includes(searchText) ||
      (g.genre || '').toLowerCase().includes(searchText)
    );
  }
  if (genreFilter)      filtered = filtered.filter(g => g.genre === genreFilter);
  if (ratingFilter > 0) filtered = filtered.filter(g => parseFloat(g.rating) >= ratingFilter);

  if (currentStatusFilter !== 'all' && currentUser) {
    filtered = filtered.filter(g => userEntries[g.id]?.status === currentStatusFilter);
  }

  switch (sortFilter) {
    case 'rating-desc': filtered.sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating)); break;
    case 'rating-asc':  filtered.sort((a, b) => parseFloat(a.rating) - parseFloat(b.rating)); break;
    case 'title-asc':   filtered.sort((a, b) => a.title.localeCompare(b.title)); break;
    case 'title-desc':  filtered.sort((a, b) => b.title.localeCompare(a.title)); break;
  }

  return filtered;
}

function applyFilters() {
  if (!gamesContainer) return;
  const filtered = getFilteredGames();
  const resCount = document.getElementById('results-count');
  if (resCount) resCount.textContent = `Найдено: ${filtered.length}`;
  renderGames(filtered, gamesContainer, true);
}

// ---------- ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ДЛЯ ДАТ ----------
function getGameTime(game) {
  const rawDate = game['Дата'] || game.createdAt;
  if (!rawDate) return 0;
  try {
    if (typeof rawDate.toDate === 'function') return rawDate.toDate().getTime();
    if (rawDate instanceof Date) return rawDate.getTime();
    return new Date(rawDate).getTime() || 0;
  } catch (e) {
    return 0;
  }
}

function getRecentGames() {
  // Сортируем по дате (сначала новые) и берём 4 штуки
  return [...allGames]
    .sort((a, b) => getGameTime(b) - getGameTime(a))
    .slice(0, 4);
}

function formatDate(rawDate) {
  if (!rawDate) return '—';
  try {
    if (typeof rawDate.toDate === 'function') {
      return rawDate.toDate().toLocaleString('ru-RU', { 
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' 
      });
    } else if (rawDate instanceof Date) {
      return rawDate.toLocaleString('ru-RU', { 
        day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' 
      });
    }
  } catch (e) {
    console.error('Ошибка парсинга даты:', e);
  }
  return '—';
}

// ---------- ОТРИСОВКА КАРТОЧЕК ----------
function renderGames(games, container, isCatalog) {
  container.innerHTML = '';

  if (games.length === 0) {
    container.innerHTML = '<p>Игр не найдено</p>';
    return;
  }

  games.forEach(game => {
    const entry  = userEntries[game.id];
    const status = entry?.status || null;

    const rawDate = game['Дата'] || game.createdAt;
    const dateStr = formatDate(rawDate);

    const card = document.createElement('div');
    card.className = 'game-card';
    card.dataset.id = game.id;

    const buttonsHtml = isCatalog ? `
      <div class="status-buttons">
        <button class="status-btn ${status === 'wishlist'  ? 'active' : ''}" data-status="wishlist">🕐 Хочу</button>
        <button class="status-btn ${status === 'playing'   ? 'active' : ''}" data-status="playing">🎮 Играю</button>
        <button class="status-btn ${status === 'completed' ? 'active' : ''}" data-status="completed">✅ Прошёл</button>
      </div>` : '';

    const detailsBtnHtml = isCatalog ? `<button class="details-btn">Подробнее</button>` : '';

    card.innerHTML = `
      <img src="${game.imageUrl || 'https://via.placeholder.com/280x150'}"
           alt="${game.title}" class="game-image">
      <h3 class="game-title">${game.title}</h3>
      <p class="game-short">Жанр: ${game.genre}</p>
      <p class="game-rating">⭐ ${game.rating}/10</p>
      <p class="game-date">📅 Добавлена: ${dateStr}</p>
      ${buttonsHtml}
      ${detailsBtnHtml}
    `;

    container.appendChild(card);
  });

  container.querySelectorAll('.status-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setStatus(btn.closest('.game-card').dataset.id, btn.dataset.status);
    });
  });

  container.querySelectorAll('.details-btn').forEach(btn => {
    btn.addEventListener('click', () => openDetails(btn.closest('.game-card').dataset.id));
  });
}

function openDetails(gameId) {
  const game = allGames.find(g => g.id === gameId);
  if (!game) return;

  const modal   = document.getElementById('details-modal');
  const content = document.getElementById('details-content');
  if (!modal || !content) return;

  const rawDate = game['Дата'] || game.createdAt;
  const dateStr = formatDate(rawDate);

  content.innerHTML = `
    <img src="${game.imageUrl || 'https://via.placeholder.com/400x200'}"
         alt="${game.title}" style="width:100%; border-radius:12px; margin-bottom:15px;">
    <h2 style="margin:0 0 15px;">${game.title}</h2>
    <p><strong>Жанр:</strong> ${game.genre}</p>
    <p><strong>Рейтинг:</strong> ⭐ ${game.rating}/10</p>
    <p><strong>Добавлена:</strong> ${dateStr}</p>
  `;
  modal.classList.add('active');
}

document.getElementById('details-close')?.addEventListener('click', () => {
  document.getElementById('details-modal')?.classList.remove('active');
});
document.getElementById('details-modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'details-modal') e.target.classList.remove('active');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') document.getElementById('details-modal')?.classList.remove('active');
});

// ---------- Фильтры ----------
document.getElementById('search-input')?.addEventListener('input', applyFilters);
document.getElementById('genre-filter')?.addEventListener('change', applyFilters);
document.getElementById('rating-filter')?.addEventListener('input', applyFilters);
document.getElementById('sort-filter')?.addEventListener('change', applyFilters);

document.getElementById('reset-filters')?.addEventListener('click', () => {
  document.getElementById('search-input').value = '';
  document.getElementById('genre-filter').value = '';
  document.getElementById('rating-filter').value = '';
  document.getElementById('sort-filter').value = 'default';
  currentStatusFilter = 'all';
  document.querySelectorAll('.status-filter-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.filter === 'all')
  );
  applyFilters();
});

document.querySelectorAll('.status-filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.status-filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentStatusFilter = btn.dataset.filter;
    applyFilters();
  });
});