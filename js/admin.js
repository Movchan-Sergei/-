// ============================================================
// js/admin.js — админка: проверка доступа, CRUD, статистика, CSV
// Использует window.db / window.auth
// ============================================================

import {
  collection, getDocs, addDoc, doc, getDoc, updateDoc, deleteDoc
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import {
  onAuthStateChanged, signOut
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

const db   = window.db;
const auth = window.auth;

// ⚠️ ЗАМЕНИ НА СВОЙ EMAIL АДМИНИСТРАТОРА
const ADMIN_EMAIL = 'admin@mail.ru';

const adminContent = document.getElementById('admin-content');
const accessDenied = document.getElementById('access-denied');
const adminLoading = document.getElementById('admin-loading');

// ============================================================
// Проверка доступа
// ============================================================
onAuthStateChanged(auth, async (user) => {
  if (user && user.email === ADMIN_EMAIL) {
    console.log('✅ Админ вошёл:', user.email);
    adminLoading.style.display = 'none';
    accessDenied.style.display = 'none';
    adminContent.style.display = 'block';
    document.getElementById('admin-email').textContent = user.email;

    await loadStats();
    await loadAdminGames();
  } else {
    console.log('❌ Не админ');
    adminLoading.style.display = 'none';
    adminContent.style.display = 'none';
    accessDenied.style.display = 'block';
    if (user) document.getElementById('denied-email').textContent = user.email;
  }
});

document.getElementById('admin-logout')?.addEventListener('click', async () => {
  await signOut(auth);
  window.location.href = 'index.html';
});

// ============================================================
// Статистика
// ============================================================
async function loadStats() {
  try {
    const gamesSnap   = await getDocs(collection(db, 'games'));
    const entriesSnap = await getDocs(collection(db, 'entries'));

    const gamesCount = gamesSnap.size;
    let totalRating = 0;
    gamesSnap.forEach(d => { totalRating += parseFloat(d.data().rating) || 0; });
    const avg = gamesCount > 0 ? (totalRating / gamesCount).toFixed(1) : '0.0';

    document.getElementById('stat-games').textContent   = gamesCount;
    document.getElementById('stat-entries').textContent = entriesSnap.size;
    document.getElementById('stat-avg').textContent     = avg;
  } catch (err) {
    console.error('❌ Ошибка статистики:', err);
  }
}

// ============================================================
// Таблица игр
// ============================================================
async function loadAdminGames() {
  const tbody = document.getElementById('admin-games-body');
  tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Загрузка...</td></tr>';

  try {
    const snap = await getDocs(collection(db, 'games'));
    tbody.innerHTML = '';

    if (snap.size === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Нет игр</td></tr>';
      return;
    }

    snap.forEach(d => {
      const g = d.data();
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><code>${d.id.substring(0, 8)}…</code></td>
        <td>${g.title}</td>
        <td>${g.genre}</td>
        <td>⭐ ${g.rating}</td>
        <td>
          <div class="admin-actions-cell">
            <button class="mini-btn edit" data-id="${d.id}">✏️</button>
            <button class="mini-btn delete" data-id="${d.id}">🗑️</button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    attachRowHandlers();
  } catch (err) {
    console.error('❌ Ошибка таблицы:', err);
    tbody.innerHTML = `<tr><td colspan="5" style="color:red;text-align:center;">Ошибка: ${err.message}</td></tr>`;
  }
}

function attachRowHandlers() {
  document.querySelectorAll('.mini-btn.delete').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('Удалить эту игру?')) return;
      try {
        await deleteDoc(doc(db, 'games', btn.dataset.id));
        await loadAdminGames();
        await loadStats();
      } catch (err) {
        alert('Ошибка: ' + err.message);
      }
    });
  });

  document.querySelectorAll('.mini-btn.edit').forEach(btn => {
    btn.addEventListener('click', () => openEditModal(btn.dataset.id));
  });
}

// ============================================================
// Добавление игры
// ============================================================
document.getElementById('add-game-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title    = document.getElementById('title').value.trim();
  const genre    = document.getElementById('genre').value.trim();
  const rating   = parseFloat(document.getElementById('rating').value);
  const imageUrl = document.getElementById('imageUrl').value.trim();

  if (!title || !genre || isNaN(rating)) {
    alert('❌ Заполните обязательные поля!');
    return;
  }

  const dateInput = document.getElementById('game-date').value;
  const gameDate = dateInput ? new Date(dateInput) : new Date();

  try {
    await addDoc(collection(db, 'games'), {
      title, genre, rating,
      imageUrl: imageUrl || 'https://via.placeholder.com/280x150',
      createdAt: gameDate,
      'Дата': gameDate 
    });
    alert('✅ Игра добавлена!');
    e.target.reset();
    await loadAdminGames();
    await loadStats();
  } catch (err) {
    alert('Ошибка: ' + err.message);
  }
});

// ============================================================
// Модалка редактирования
// ============================================================
const editModal = document.getElementById('edit-modal');
const editForm  = document.getElementById('edit-form');

async function openEditModal(id) {
  try {
    const snap = await getDoc(doc(db, 'games', id));
    if (!snap.exists()) { alert('Игра не найдена'); return; }
    const g = snap.data();
    document.getElementById('edit-id').value       = id;
    document.getElementById('edit-title').value    = g.title || '';
    document.getElementById('edit-genre').value    = g.genre || '';
    document.getElementById('edit-rating').value   = g.rating || 0;
    document.getElementById('edit-imageUrl').value = g.imageUrl || '';
    editModal.classList.add('active');
  } catch (err) {
    alert('Ошибка: ' + err.message);
  }
}

editForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const id       = document.getElementById('edit-id').value;
  const title    = document.getElementById('edit-title').value.trim();
  const genre    = document.getElementById('edit-genre').value.trim();
  const rating   = parseFloat(document.getElementById('edit-rating').value);
  const imageUrl = document.getElementById('edit-imageUrl').value.trim();

  if (!title || !genre || isNaN(rating)) {
    alert('❌ Заполните поля!');
    return;
  }

  try {
    await updateDoc(doc(db, 'games', id), { title, genre, rating, imageUrl });
    alert('✅ Игра обновлена!');
    editModal.classList.remove('active');
    editForm.reset();
    await loadAdminGames();
    await loadStats();
  } catch (err) {
    alert('Ошибка: ' + err.message);
  }
});

document.getElementById('cancel-edit')?.addEventListener('click', () => {
  editModal.classList.remove('active');
  editForm.reset();
});
document.getElementById('edit-close')?.addEventListener('click', () => {
  editModal.classList.remove('active');
});
editModal?.addEventListener('click', (e) => {
  if (e.target === editModal) editModal.classList.remove('active');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') editModal?.classList.remove('active');
});

// ============================================================
// Обновить / Экспорт CSV
// ============================================================
document.getElementById('refresh-btn')?.addEventListener('click', async () => {
  await loadAdminGames();
  await loadStats();
});

document.getElementById('export-csv')?.addEventListener('click', async () => {
  try {
    const snap = await getDocs(collection(db, 'games'));
    let csv = 'ID,Название,Жанр,Рейтинг,Картинка\n';
    snap.forEach(d => {
      const g = d.data();
      csv += `"${d.id}","${g.title}","${g.genre}","${g.rating}","${g.imageUrl || ''}"\n`;
    });
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `games_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (err) {
    alert('Ошибка экспорта: ' + err.message);
  }
});