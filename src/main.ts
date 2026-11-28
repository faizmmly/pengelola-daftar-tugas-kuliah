import "./style.css";
import { Store } from "./store/Store";
import type { Task, FilterStatus, SortBy } from "./types";
import { sortItems } from "./utils/collection";
import { dom } from "./ui/dom";
import { showToast } from "./ui/toast";
import { initModal, openDeleteModal } from "./ui/modal";
import { renderStatsPanel } from "./ui/statsPanel";
import { renderTaskList } from "./ui/taskList";
import { initForm, startEdit } from "./ui/form";

// Konfigurasi dari .env (non-rahasia)
const appName: string = import.meta.env.VITE_APP_NAME ?? "TaskFaizM - Pengelola Daftar Tugas Kuliah";
const appVersion: string = import.meta.env.VITE_APP_VERSION ?? "1.0.0";

let currentFilter: FilterStatus = "Semua";
let currentSort: SortBy = "deadline";
let selectedCourse: string | null = null;
let selectedDate: string | null = null;
let currentView: "list" | "agenda" = "list";
let celebratedAllDone = false;
let lastDeletedTask: Task | null = null;

const comparators: Record<SortBy, (a: Task, b: Task) => number> = {
  deadline: (a, b) => {
    if (a.status !== b.status) return a.status === "Belum Selesai" ? -1 : 1;
    return a.deadline.localeCompare(b.deadline);
  },
  terbaru: (a, b) => b.id - a.id,
  nama: (a, b) => a.title.localeCompare(b.title, "id"),
};

const store = new Store<Task>("tasks");

dom.appTitle.textContent = appName;
dom.appVersion.textContent = `v${appVersion}`;
document.title = appName;

// 1. Dark / Light Mode Toggle
const themeToggle = document.getElementById("theme-toggle");
const themeIcon = document.getElementById("theme-icon");
const themeLabel = document.getElementById("theme-label");

function applyTheme(theme: "light" | "dark"): void {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("task_app_theme", theme);
  if (themeIcon) themeIcon.textContent = theme === "dark" ? "☀️" : "🌙";
  if (themeLabel) themeLabel.textContent = theme === "dark" ? "Light" : "Dark";
}

const savedTheme = localStorage.getItem("task_app_theme") as "light" | "dark" | null;
applyTheme(savedTheme ?? "light");

themeToggle?.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  applyTheme(current === "dark" ? "light" : "dark");
});

// 2. Quick Deadline Presets (Hari Ini, Besok, +7 Hari)
document.querySelectorAll<HTMLButtonElement>(".quick-date-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const days = Number(btn.dataset.days ?? 0);
    const target = new Date();
    target.setDate(target.getDate() + days);
    const yyyy = target.getFullYear();
    const mm = String(target.getMonth() + 1).padStart(2, "0");
    const dd = String(target.getDate()).padStart(2, "0");
    const deadlineInput = document.getElementById("deadline") as HTMLInputElement | null;
    if (deadlineInput) deadlineInput.value = `${yyyy}-${mm}-${dd}`;
  });
});

// 3. Sinkronisasi Datalist Mata Kuliah Otomatis
function syncCourseSuggestions(tasks: Task[]): void {
  const datalist = document.getElementById("course-suggestions");
  if (!datalist) return;
  const uniqueCourses = Array.from(new Set(tasks.map((t) => t.course.trim()).filter(Boolean)));
  datalist.innerHTML = uniqueCourses.map((c) => `<option value="${c}"></option>`).join("");
}

// 4. Filter Mata Kuliah Aktif
const activeCourseBar = document.getElementById("active-course-bar");
const activeCourseName = document.getElementById("active-course-name");
const resetCourseBtn = document.getElementById("reset-course-filter");

resetCourseBtn?.addEventListener("click", () => {
  selectedCourse = null;
  render();
});

document.getElementById("stats-detail")?.addEventListener("click", (e) => {
  const item = (e.target as HTMLElement).closest(".course-stats li");
  if (!item) return;
  const courseText = item.querySelector("span")?.textContent?.trim();
  if (courseText) {
    selectedCourse = courseText;
    setActiveFilter("Semua");
    dom.list.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
});

// 5. Sinkronisasi State Filter (Sidebar + Filter Tabs)
function setActiveFilter(filter: FilterStatus): void {
  currentFilter = filter;

  dom.filters.querySelectorAll("button").forEach((el) => {
    el.classList.toggle("active", el.getAttribute("data-filter") === filter);
  });

  document.querySelectorAll<HTMLButtonElement>(".nav-item[data-nav-filter]").forEach((navBtn) => {
    navBtn.classList.toggle("active", navBtn.dataset.navFilter === filter);
  });

  render();
}

// 6. Efek Konfeti saat semua tugas selesai (100%)
function triggerConfetti(): void {
  const colors = ["#6366f1", "#10b981", "#f59e0b", "#38bdf8", "#f43f5e"];
  for (let i = 0; i < 42; i++) {
    const piece = document.createElement("span");
    piece.className = "confetti-piece";
    piece.style.left = `${Math.random() * 100}vw`;
    piece.style.backgroundColor = colors[i % colors.length];
    piece.style.animationDelay = `${Math.random() * 0.45}s`;
    document.body.appendChild(piece);
    window.setTimeout(() => piece.remove(), 2900);
  }
}

// 7. Render Mode Agenda (Kelompok Waktu)
function renderAgendaView(tasks: Task[]): void {
  if (tasks.length === 0) {
    renderTaskList([], store.getAll().length);
    return;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const groups: Record<string, Task[]> = {
    "🚨 Terlewat Deadline": [],
    "🔥 Hari Ini & Besok": [],
    "📅 7 Hari Ke Depan": [],
    "🗓️ Mendatang": [],
    "✅ Sudah Selesai": [],
  };

  tasks.forEach((t) => {
    if (t.status === "Selesai") {
      groups["✅ Sudah Selesai"].push(t);
      return;
    }
    const due = new Date(`${t.deadline}T00:00:00`);
    const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) groups["🚨 Terlewat Deadline"].push(t);
    else if (diffDays <= 1) groups["🔥 Hari Ini & Besok"].push(t);
    else if (diffDays <= 7) groups["📅 7 Hari Ke Depan"].push(t);
    else groups["🗓️ Mendatang"].push(t);
  });

  dom.list.innerHTML = "";
  Object.entries(groups).forEach(([label, items]) => {
    if (items.length === 0) return;

    const groupLi = document.createElement("li");
    groupLi.className = "agenda-group";
    groupLi.innerHTML = `
      <div class="agenda-group-header">
        <span>${label}</span>
        <span class="agenda-count">${items.length} tugas</span>
      </div>
      <ul class="agenda-sublist"></ul>
    `;

    const subUl = groupLi.querySelector(".agenda-sublist") as HTMLUListElement;
    const tempUl = document.createElement("ul");
    const originalList = dom.list;
    (dom as { list: HTMLElement }).list = tempUl;
    renderTaskList(items, store.getAll().length);
    (dom as { list: HTMLElement }).list = originalList;

    subUl.innerHTML = tempUl.innerHTML;
    dom.list.appendChild(groupLi);
  });
}

// 8. Mini Calendar & Donut Chart Renderer
function renderCalendarAndDonut(allTasks: Task[]): void {
  const calGrid = document.getElementById("mini-calendar-grid");
  const calMonthLabel = document.getElementById("cal-month-label");
  const calClearBtn = document.getElementById("cal-clear-date");

  if (calClearBtn) calClearBtn.hidden = !selectedDate;

  if (calGrid && calMonthLabel) {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const todayStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    calMonthLabel.textContent = now.toLocaleDateString("id-ID", { month: "long", year: "numeric" });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const taskDates = new Set(allTasks.filter((t) => t.status !== "Selesai").map((t) => t.deadline));

    let html = "";
    for (let i = 0; i < firstDay; i++) {
      html += `<span class="cal-day empty"></span>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const cls = [
        "cal-day",
        dateStr === todayStr ? "today" : "",
        dateStr === selectedDate ? "selected" : "",
        taskDates.has(dateStr) ? "has-task" : "",
      ].filter(Boolean).join(" ");
      html += `<button type="button" class="${cls}" data-cal-date="${dateStr}">${d}</button>`;
    }
    calGrid.innerHTML = html;
  }

  // Update Donut Chart
  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);

  const done = allTasks.filter((t) => t.status === "Selesai").length;
  const late = allTasks.filter((t) => t.status !== "Selesai" && new Date(`${t.deadline}T00:00:00`) < todayMidnight).length;
  const pending = Math.max(0, allTasks.length - done - late);
  const pct = allTasks.length > 0 ? Math.round((done / allTasks.length) * 100) : 0;

  const arc = document.getElementById("donut-progress-arc");
  const donutPct = document.getElementById("donut-percent");
  const legDone = document.getElementById("leg-done");
  const legPending = document.getElementById("leg-pending");
  const legLate = document.getElementById("leg-late");

  if (arc) arc.setAttribute("stroke-dasharray", `${pct}, 100`);
  if (donutPct) donutPct.textContent = `${pct}%`;
  if (legDone) legDone.textContent = String(done);
  if (legPending) legPending.textContent = String(pending);
  if (legLate) legLate.textContent = String(late);
}

// 9. Render Utama
function render(): void {
  const all = store.getAll();
  const keyword = dom.searchInput.value.trim().toLowerCase();

  const clearBtn = document.getElementById("clear-search-btn");
  if (clearBtn) clearBtn.hidden = keyword.length === 0;

  if (activeCourseBar && activeCourseName) {
    activeCourseBar.hidden = !selectedCourse;
    activeCourseName.textContent = selectedCourse ?? "";
  }

  const filtered = all.filter((t) => {
    const matchesFilter = currentFilter === "Semua" || t.status === currentFilter;
    const matchesCourse = !selectedCourse || t.course.toLowerCase() === selectedCourse.toLowerCase();
    const matchesDate = !selectedDate || t.deadline === selectedDate;
    const matchesSearch =
      t.title.toLowerCase().includes(keyword) ||
      t.course.toLowerCase().includes(keyword);
    return matchesFilter && matchesCourse && matchesDate && matchesSearch;
  });

  syncCourseSuggestions(all);
  renderStatsPanel(all);
  renderCalendarAndDonut(all);

  const sorted = sortItems(filtered, comparators[currentSort]);
  if (currentView === "agenda") {
    renderAgendaView(sorted);
  } else {
    renderTaskList(sorted, all.length);
  }

  // Update Badge Angka di Menu Sidebar & Selebrasi 100%
  const doneCount = all.filter((t) => t.status === "Selesai").length;
  const pendingCount = all.length - doneCount;
  const percent = all.length > 0 ? Math.round((doneCount / all.length) * 100) : 0;

  const badgeAll = document.getElementById("badge-all");
  const badgePending = document.getElementById("badge-pending");
  const badgeDone = document.getElementById("badge-done");
  if (badgeAll) badgeAll.textContent = String(all.length);
  if (badgePending) badgePending.textContent = String(pendingCount);
  if (badgeDone) badgeDone.textContent = String(doneCount);

  if (all.length > 0 && percent === 100 && !celebratedAllDone) {
    celebratedAllDone = true;
    triggerConfetti();
  } else if (percent < 100) {
    celebratedAllDone = false;
  }
}

initForm(store, render);

// 10. Hapus Tugas + Tombol Undo di Toast
initModal((id) => {
  const target = store.getAll().find((t) => t.id === id) ?? null;
  lastDeletedTask = target;
  store.remove(id);
  render();

  if (lastDeletedTask) {
    const toastEl = document.getElementById("toast");
    if (toastEl) {
      toastEl.className = "toast danger show";
      toastEl.innerHTML = `<span>Tugas dihapus.</span><button type="button" id="undo-delete-btn" class="toast-undo-btn">Urungkan</button>`;
      document.getElementById("undo-delete-btn")?.addEventListener("click", () => {
        if (!lastDeletedTask) return;
        store.add(lastDeletedTask);
        lastDeletedTask = null;
        toastEl.classList.remove("show");
        showToast("Tugas berhasil dipulihkan!", "success");
        render();
      });
    }
  } else {
    showToast("Tugas berhasil dihapus!", "danger");
  }
});

// Aksi pada kartu: toggle, edit, salin, hapus
dom.list.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest("button");
  if (!btn) return;
  const id = Number(btn.dataset.id);
  const task = store.getAll().find((t) => t.id === id);
  if (!task) return;

  switch (btn.dataset.act) {
    case "delete":
      openDeleteModal(id);
      break;
    case "toggle": {
      const newStatus = task.status === "Selesai" ? "Belum Selesai" : "Selesai";
      store.update(id, { status: newStatus });
      showToast(`Status diubah menjadi ${newStatus}`, "success");
      render();
      break;
    }
    case "edit":
      startEdit(task);
      document.getElementById("form-section")?.scrollIntoView({ behavior: "smooth", block: "center" });
      break;
    case "duplicate":
      store.add({
        id: Date.now(),
        title: `${task.title} (salinan)`,
        course: task.course,
        deadline: task.deadline,
        status: "Belum Selesai",
      });
      showToast("Tugas berhasil disalin!", "success");
      render();
      break;
  }
});

dom.searchInput.addEventListener("input", render);

document.getElementById("clear-search-btn")?.addEventListener("click", () => {
  dom.searchInput.value = "";
  dom.searchInput.focus();
  render();
});

// Shortcut keyboard "/" untuk fokus ke kolom pencarian
document.addEventListener("keydown", (e) => {
  const activeTag = document.activeElement?.tagName;
  if (e.key === "/" && activeTag !== "INPUT" && activeTag !== "TEXTAREA" && activeTag !== "SELECT") {
    e.preventDefault();
    dom.searchInput.focus();
  }
});

dom.sortSelect.addEventListener("change", () => {
  currentSort = dom.sortSelect.value as SortBy;
  render();
});

dom.filters.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest("button");
  if (!btn) return;
  setActiveFilter(btn.getAttribute("data-filter") as FilterStatus);
});

// Switcher Mode Daftar vs Mode Agenda
document.querySelectorAll<HTMLButtonElement>(".view-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentView = btn.dataset.view === "agenda" ? "agenda" : "list";
    document.querySelectorAll(".view-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    render();
  });
});

// Navigasi filter lewat menu sidebar kiri
document.querySelectorAll<HTMLButtonElement>(".nav-item[data-nav-filter]").forEach((navBtn) => {
  navBtn.addEventListener("click", () => {
    setActiveFilter(navBtn.dataset.navFilter as FilterStatus);
  });
});

document.getElementById("nav-focus-form")?.addEventListener("click", () => {
  const titleInput = document.getElementById("title") as HTMLInputElement | null;
  document.getElementById("form-section")?.scrollIntoView({ behavior: "smooth", block: "center" });
  titleInput?.focus();
});

// 11. Focus Timer (Pomodoro 25 Menit)
let pomoSeconds = 25 * 60;
let pomoTimerId: number | null = null;
const pomoDisplay = document.getElementById("pomodoro-display");
const pomoToggle = document.getElementById("pomo-toggle");
const pomoReset = document.getElementById("pomo-reset");

function updatePomoUI(): void {
  if (!pomoDisplay) return;
  const mins = String(Math.floor(pomoSeconds / 60)).padStart(2, "0");
  const secs = String(pomoSeconds % 60).padStart(2, "0");
  pomoDisplay.textContent = `${mins}:${secs}`;
}

pomoToggle?.addEventListener("click", () => {
  if (pomoTimerId !== null) {
    window.clearInterval(pomoTimerId);
    pomoTimerId = null;
    pomoToggle.textContent = "Lanjut";
    return;
  }
  pomoToggle.textContent = "Jeda";
  pomoTimerId = window.setInterval(() => {
    if (pomoSeconds > 0) {
      pomoSeconds--;
      updatePomoUI();
    } else {
      window.clearInterval(pomoTimerId!);
      pomoTimerId = null;
      pomoToggle.textContent = "Mulai";
      pomoSeconds = 25 * 60;
      updatePomoUI();
      showToast("Sesi fokus 25 menit selesai! Saatnya istirahat sejenak 🎉", "success");
    }
  }, 1000);
});

pomoReset?.addEventListener("click", () => {
  if (pomoTimerId !== null) {
    window.clearInterval(pomoTimerId);
    pomoTimerId = null;
  }
  pomoSeconds = 25 * 60;
  if (pomoToggle) pomoToggle.textContent = "Mulai";
  updatePomoUI();
});

// 12. Export & Import JSON Backup
document.getElementById("export-json-btn")?.addEventListener("click", () => {
  const dataStr = JSON.stringify(store.getAll(), null, 2);
  const blob = new Blob([dataStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `backup-tugas-kuliah-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Cadangan data JSON berhasil diunduh!", "success");
});

document.getElementById("import-json-input")?.addEventListener("change", async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) throw new Error("Format tidak valid");
    parsed.forEach((item) => {
      if (item && typeof item.title === "string" && typeof item.course === "string" && typeof item.deadline === "string") {
        store.add({
          id: Date.now() + Math.floor(Math.random() * 10000),
          title: item.title,
          course: item.course,
          deadline: item.deadline,
          status: item.status === "Selesai" ? "Selesai" : "Belum Selesai",
        });
      }
    });
    showToast("Data tugas berhasil dipulihkan!", "success");
    render();
  } catch {
    showToast("File JSON tidak valid.", "danger");
  }
});

// 13. Sapaan Real-Time, Jam & Tanggal Hari Ini
function initDynamicHeader(): void {
  const greetingEl = document.getElementById("dynamic-greeting");
  const dateLabelEl = document.getElementById("today-date-label");
  const clockEl = document.getElementById("live-clock");

  const updateTime = () => {
    const now = new Date();
    const hour = now.getHours();
    const greet =
      hour < 11 ? "Selamat Pagi 👋" :
      hour < 15 ? "Selamat Siang ☀️" :
      hour < 18 ? "Selamat Sore 🌤️" : "Selamat Malam 🌙";

    if (greetingEl) greetingEl.textContent = greet;
    if (dateLabelEl) {
      dateLabelEl.textContent = now.toLocaleDateString("id-ID", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
    if (clockEl) {
      const timeText = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
      clockEl.textContent = `Pukul ${timeText}`;
    }
  };

  updateTime();
  window.setInterval(updateTime, 15000);
}
initDynamicHeader();

// 14. Quick Template Tugas
document.querySelectorAll<HTMLButtonElement>(".tpl-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const titleInput = document.getElementById("title") as HTMLInputElement | null;
    const deadlineInput = document.getElementById("deadline") as HTMLInputElement | null;
    if (titleInput) {
      titleInput.value = btn.dataset.tpl ?? "";
      titleInput.focus();
    }
    if (deadlineInput && !deadlineInput.value) {
      const next = new Date();
      next.setDate(next.getDate() + 3);
      deadlineInput.value = next.toISOString().slice(0, 10);
    }
  });
});

// 15. Interaksi Klik Tanggal Kalender Mini
document.getElementById("mini-calendar-grid")?.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".cal-day[data-cal-date]");
  if (!btn) return;
  const clickedDate = btn.dataset.calDate ?? null;
  selectedDate = selectedDate === clickedDate ? null : clickedDate;
  render();
});

document.getElementById("cal-clear-date")?.addEventListener("click", () => {
  selectedDate = null;
  render();
});

// Toggle Drawer Menu Mobile
const appSidebar = document.getElementById("app-sidebar");
const mobileMenuBtn = document.getElementById("mobile-menu-toggle");
const sidebarDrawer = document.getElementById("sidebar-drawer");

function syncMobileDrawer(): void {
  if (!sidebarDrawer || !appSidebar) return;
  if (window.innerWidth <= 900) {
    const isOpen = appSidebar.classList.contains("open");
    sidebarDrawer.hidden = !isOpen;
  } else {
    sidebarDrawer.hidden = false;
  }
}

syncMobileDrawer();
window.addEventListener("resize", syncMobileDrawer);

mobileMenuBtn?.addEventListener("click", () => {
  const isOpen = appSidebar?.classList.toggle("open") ?? false;
  mobileMenuBtn.setAttribute("aria-expanded", String(isOpen));
  mobileMenuBtn.textContent = isOpen ? "✕ Tutup" : "☰ Menu";
  syncMobileDrawer();
});

document.querySelectorAll(".sidebar-drawer .nav-item").forEach((item) => {
  item.addEventListener("click", () => {
    if (window.innerWidth <= 900 && appSidebar?.classList.contains("open")) {
      appSidebar.classList.remove("open");
      mobileMenuBtn?.setAttribute("aria-expanded", "false");
      if (mobileMenuBtn) mobileMenuBtn.textContent = "☰ Menu";
      syncMobileDrawer();
    }
  });
});

render();