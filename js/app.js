/* =========================================================
   app.js — Todo-List Life Dashboard
   Single JavaScript file using Module Object Pattern
   ========================================================= */

/* ---------------------------------------------------------
   StorageManager
   Utility for reading/writing Local Storage with safe JSON
   --------------------------------------------------------- */
const StorageManager = {
  KEYS: {
    USER_NAME:      'tldb_userName',
    TIMER_DURATION: 'tldb_timerDuration',
    TASKS:          'tldb_tasks',
    LINKS:          'tldb_links',
    THEME:          'tldb_theme',
  },

  /** Serialize value to JSON and persist it */
  save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  },

  /**
   * Load and parse a value from Local Storage.
   * Returns `fallback` when the key is absent or the stored
   * string is not valid JSON.
   */
  load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
};

/* ---------------------------------------------------------
   ThemeManager
   Manages light / dark mode via a CSS class on <body>
   --------------------------------------------------------- */
const ThemeManager = {
  current: 'light',

  /** Read saved theme, apply it, and wire the toggle button */
  init() {
    this.current = StorageManager.load(StorageManager.KEYS.THEME, 'light');
    this.apply(this.current);

    const btn = document.getElementById('theme-toggle');
    if (btn) btn.addEventListener('click', () => this.toggle());
  },

  /** Switch to the opposite theme, persist, and apply */
  toggle() {
    this.current = this.current === 'light' ? 'dark' : 'light';
    StorageManager.save(StorageManager.KEYS.THEME, this.current);
    this.apply(this.current);
  },

  /** Add or remove the 'dark' class on <body> and update icon */
  apply(theme) {
    document.body.classList.toggle('dark', theme === 'dark');
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.textContent = theme === 'dark' ? '☀️' : '🌙';
  },
};

/* ---------------------------------------------------------
   GreetingWidget
   Shows time, date, contextual greeting, and user's name
   --------------------------------------------------------- */
const GreetingWidget = {
  userName:   'Friend',
  intervalId: null,

  /** Format hours + minutes as "HH:MM" with zero-padding */
  formatTime(hour, minute) {
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  },

  /** Format a Date as "Monday, 30 June 2025" */
  formatDate(date) {
    return date.toLocaleDateString('en-GB', {
      weekday: 'long',
      day:     'numeric',
      month:   'long',
      year:    'numeric',
    });
  },

  /**
   * Return time-of-day greeting string based on the hour (0–23).
   *   05–11 → Good Morning
   *   12–17 → Good Afternoon
   *   18–20 → Good Evening
   *   else  → Good Night
   */
  getGreeting(hour) {
    if (hour >= 5 && hour <= 11) return 'Good Morning';
    if (hour >= 12 && hour <= 17) return 'Good Afternoon';
    if (hour >= 18 && hour <= 20) return 'Good Evening';
    return 'Good Night';
  },

  /** Persist the name and refresh the display */
  saveName(name) {
    this.userName = name;
    StorageManager.save(StorageManager.KEYS.USER_NAME, name);
    this.render();
  },

  /** Push current state into DOM */
  render() {
    const now     = new Date();
    const hour    = now.getHours();
    const minute  = now.getMinutes();

    const elGreeting = document.getElementById('greeting-text');
    const elName     = document.getElementById('greeting-name');
    const elTime     = document.getElementById('clock-time');
    const elDate     = document.getElementById('clock-date');

    if (elGreeting) elGreeting.textContent = this.getGreeting(hour) + ',';
    if (elName)     elName.textContent     = this.userName;
    if (elTime)     elTime.textContent     = this.formatTime(hour, minute);
    if (elDate)     elDate.textContent     = this.formatDate(now);
  },

  /** Called every second by the clock interval */
  updateClock() {
    this.render();
  },

  /** Load saved name, start the clock, and bind the name form */
  init() {
    this.userName = StorageManager.load(StorageManager.KEYS.USER_NAME, 'Friend');
    this.render();

    // Update clock every second
    this.intervalId = setInterval(() => this.updateClock(), 1000);

    // Name save button
    const saveBtn  = document.getElementById('name-save-btn');
    const nameInput = document.getElementById('name-input');

    if (nameInput) {
      // Pre-fill input if a name was previously saved
      if (this.userName !== 'Friend') nameInput.value = this.userName;

      // Clear any lingering error while user types
      nameInput.addEventListener('input', () => {
        const errEl = document.getElementById('name-error');
        if (errEl) errEl.textContent = '';
      });
    }

    if (saveBtn && nameInput) {
      saveBtn.addEventListener('click', () => {
        const val = nameInput.value.trim();
        if (val.length === 0) {
          const errEl = document.getElementById('name-error');
          if (errEl) errEl.textContent = 'Name cannot be empty.';
          return;
        }
        this.saveName(val);
        nameInput.value = '';
      });
    }
  },
};

/* ---------------------------------------------------------
   FocusTimer
   Pomodoro-style countdown timer
   --------------------------------------------------------- */
const FocusTimer = {
  configured: 25,  // minutes
  remaining:  1500, // seconds
  running:    false,
  intervalId: null,

  /** Format a total seconds count as "MM:SS" */
  formatTime(seconds) {
    const mm = Math.floor(seconds / 60);
    const ss = seconds % 60;
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  },

  /** Update the #timer-display element */
  render() {
    const el = document.getElementById('timer-display');
    if (el) el.textContent = this.formatTime(this.remaining);
  },

  /** Begin countdown (guard against double-start) */
  start() {
    if (this.running) return;
    this.running = true;

    this.intervalId = setInterval(() => {
      if (this.remaining <= 0) {
        this.onComplete();
        return;
      }
      this.remaining -= 1;
      this.render();
    }, 1000);
  },

  /** Pause at the current remaining time */
  stop() {
    clearInterval(this.intervalId);
    this.intervalId = null;
    this.running    = false;
  },

  /** Stop and restore the configured duration */
  reset() {
    this.stop();
    this.remaining = this.configured * 60;
    this.render();
  },

  /**
   * Set a new configured duration (1–120 minutes).
   * Invalid values show an inline error and leave state unchanged.
   */
  setDuration(minutes) {
    const errEl = document.getElementById('duration-error');

    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
      if (errEl) errEl.textContent = 'Duration must be between 1 and 120 minutes.';
      return;
    }

    if (errEl) errEl.textContent = '';
    this.configured = minutes;
    StorageManager.save(StorageManager.KEYS.TIMER_DURATION, minutes);
    this.reset();
  },

  /** Fired when the countdown hits zero */
  onComplete() {
    this.stop();
    this.render();

    // Pulse visual feedback on the timer display
    const display = document.getElementById('timer-display');
    if (display) {
      display.classList.add('pulse');
      display.addEventListener('animationend', () => display.classList.remove('pulse'), { once: true });
    }

    // Try browser Notification; fall back to AudioContext beep
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('Focus session complete!', {
        body: 'Time to take a break.',
        icon: '',
      });
    } else if (typeof Notification !== 'undefined' && Notification.permission !== 'denied') {
      Notification.requestPermission().then(permission => {
        if (permission === 'granted') {
          new Notification('Focus session complete!', { body: 'Time to take a break.' });
        } else {
          this._playBeep();
        }
      });
    } else {
      this._playBeep();
    }
  },

  /** Simple AudioContext beep as a notification fallback */
  _playBeep() {
    try {
      const ctx  = new (window.AudioContext || window.webkitAudioContext)();
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.8);
    } catch {
      // AudioContext not available — silently ignore
    }
  },

  /** Load saved duration, render, and bind controls */
  init() {
    this.configured = StorageManager.load(StorageManager.KEYS.TIMER_DURATION, 25);
    this.remaining  = this.configured * 60;
    this.running    = false;
    this.intervalId = null;
    this.render();

    const startBtn   = document.getElementById('timer-start-btn');
    const stopBtn    = document.getElementById('timer-stop-btn');
    const resetBtn   = document.getElementById('timer-reset-btn');
    const durationIn = document.getElementById('duration-input');
    const durationBtn = document.getElementById('duration-save-btn');

    if (startBtn)   startBtn.addEventListener('click',  () => this.start());
    if (stopBtn)    stopBtn.addEventListener('click',   () => this.stop());
    if (resetBtn)   resetBtn.addEventListener('click',  () => this.reset());

    if (durationIn) {
      durationIn.addEventListener('input', () => {
        const errEl = document.getElementById('duration-error');
        if (errEl) errEl.textContent = '';
      });
    }

    if (durationBtn && durationIn) {
      durationBtn.addEventListener('click', () => {
        const val = parseInt(durationIn.value, 10);
        this.setDuration(val);
        if (this.configured === val) durationIn.value = '';
      });
    }
  },
};

/* ---------------------------------------------------------
   TodoList
   Manages a list of tasks with add / toggle / edit / delete
   --------------------------------------------------------- */
const TodoList = {
  tasks: [],

  /** Persist the current tasks array */
  saveTasks() {
    StorageManager.save(StorageManager.KEYS.TASKS, this.tasks);
  },

  /** Add a task if the text is non-empty after trimming */
  addTask(text) {
    const errEl = document.getElementById('task-error');

    if (!text || text.trim().length === 0) {
      if (errEl) errEl.textContent = 'Task cannot be empty.';
      return;
    }

    if (errEl) errEl.textContent = '';

    const task = {
      id:        Date.now().toString(),
      text:      text.trim(),
      completed: false,
      createdAt: Date.now(),
    };

    this.tasks.push(task);
    this.saveTasks();
    this.render();
  },

  /** Flip a task's completed state */
  toggleTask(id) {
    const task = this.tasks.find(t => t.id === id);
    if (!task) return;
    task.completed = !task.completed;
    this.saveTasks();
    this.render();
  },

  /**
   * Update a task's text.
   * Whitespace-only or empty text is rejected.
   */
  editTask(id, newText) {
    if (!newText || newText.trim().length === 0) return;

    const task = this.tasks.find(t => t.id === id);
    if (!task) return;

    task.text = newText.trim();
    this.saveTasks();
    this.render();
  },

  /** Permanently remove a task by id */
  deleteTask(id) {
    this.tasks = this.tasks.filter(t => t.id !== id);
    this.saveTasks();
    this.render();
  },

  /** Build a DOM element for a single task */
  renderTask(task) {
    const li = document.createElement('li');
    li.className = 'task-item' + (task.completed ? ' completed' : '');
    li.dataset.id = task.id;

    // Toggle button
    const toggleBtn = document.createElement('button');
    toggleBtn.className   = 'task-toggle';
    toggleBtn.textContent = task.completed ? '✓' : '';
    toggleBtn.setAttribute('aria-label', task.completed ? 'Mark as incomplete' : 'Mark as complete');
    toggleBtn.addEventListener('click', () => this.toggleTask(task.id));

    // Task text span
    const textSpan = document.createElement('span');
    textSpan.className   = 'task-text';
    textSpan.textContent = task.text;

    // Edit button
    const editBtn = document.createElement('button');
    editBtn.className   = 'btn-icon';
    editBtn.textContent = '✏️';
    editBtn.setAttribute('aria-label', 'Edit task');
    editBtn.addEventListener('click', () => this._showEditInput(li, task));

    // Delete button
    const deleteBtn = document.createElement('button');
    deleteBtn.className   = 'btn-icon btn-danger';
    deleteBtn.textContent = '🗑️';
    deleteBtn.setAttribute('aria-label', 'Delete task');
    deleteBtn.addEventListener('click', () => this.deleteTask(task.id));

    const actions = document.createElement('div');
    actions.className = 'task-actions';
    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);

    li.appendChild(toggleBtn);
    li.appendChild(textSpan);
    li.appendChild(actions);

    return li;
  },

  /** Replace a task's display with an inline edit input */
  _showEditInput(li, task) {
    // Clear existing content
    li.innerHTML = '';

    const editInput = document.createElement('input');
    editInput.type      = 'text';
    editInput.className = 'task-edit-input';
    editInput.value     = task.text;
    editInput.setAttribute('aria-label', 'Edit task text');

    const errSpan = document.createElement('span');
    errSpan.className = 'error-msg';

    const saveBtn   = document.createElement('button');
    saveBtn.textContent = '💾';
    saveBtn.className   = 'btn-icon';
    saveBtn.setAttribute('aria-label', 'Save edit');

    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = '✕';
    cancelBtn.className   = 'btn-icon';
    cancelBtn.setAttribute('aria-label', 'Cancel edit');

    const doSave = () => {
      const newText = editInput.value;
      if (!newText || newText.trim().length === 0) {
        errSpan.textContent = 'Task text cannot be empty.';
        return;
      }
      this.editTask(task.id, newText);
    };

    const doCancel = () => this.render();

    saveBtn.addEventListener('click', doSave);
    cancelBtn.addEventListener('click', doCancel);
    editInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') doSave();
      if (e.key === 'Escape') doCancel();
    });

    const actions = document.createElement('div');
    actions.className = 'task-actions';
    actions.appendChild(saveBtn);
    actions.appendChild(cancelBtn);

    li.appendChild(editInput);
    li.appendChild(errSpan);
    li.appendChild(actions);

    editInput.focus();
  },

  /** Re-render the full task list and update the incomplete counter */
  render() {
    const list = document.getElementById('task-list');
    if (!list) return;

    list.innerHTML = '';
    this.tasks.forEach(task => list.appendChild(this.renderTask(task)));

    const count   = this.tasks.filter(t => !t.completed).length;
    const countEl = document.getElementById('todo-count');
    if (countEl) countEl.textContent = `${count} task${count !== 1 ? 's' : ''} left`;
  },

  /** Load persisted tasks, render, and bind the add-task form */
  init() {
    this.tasks = StorageManager.load(StorageManager.KEYS.TASKS, []);
    this.render();

    const taskInput = document.getElementById('task-input');
    const addBtn    = document.getElementById('task-add-btn');

    if (taskInput) {
      taskInput.addEventListener('input', () => {
        const errEl = document.getElementById('task-error');
        if (errEl) errEl.textContent = '';
      });

      taskInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') addBtn && addBtn.click();
      });
    }

    if (addBtn && taskInput) {
      addBtn.addEventListener('click', () => {
        this.addTask(taskInput.value);
        taskInput.value = '';
      });
    }
  },
};

/* ---------------------------------------------------------
   QuickLinks
   Manages bookmarks that open in a new tab
   --------------------------------------------------------- */
const QuickLinks = {
  links: [],

  /** Validate that a URL begins with http:// or https:// */
  validateUrl(url) {
    return typeof url === 'string' &&
      (url.startsWith('http://') || url.startsWith('https://'));
  },

  /** Persist the current links array */
  saveLinks() {
    StorageManager.save(StorageManager.KEYS.LINKS, this.links);
  },

  /** Add a link after validating label and URL */
  addLink(label, url) {
    const errEl = document.getElementById('link-error');

    if (!label || label.trim().length === 0) {
      if (errEl) errEl.textContent = 'Label cannot be empty.';
      return;
    }

    if (!this.validateUrl(url)) {
      if (errEl) errEl.textContent = 'URL must start with http:// or https://';
      return;
    }

    if (errEl) errEl.textContent = '';

    const link = {
      id:    Date.now().toString(),
      label: label.trim(),
      url:   url.trim(),
    };

    this.links.push(link);
    this.saveLinks();
    this.render();
  },

  /** Remove a link by id */
  deleteLink(id) {
    this.links = this.links.filter(l => l.id !== id);
    this.saveLinks();
    this.render();
  },

  /** Build a DOM element for a single link */
  renderLink(link) {
    const li = document.createElement('li');
    li.className = 'link-item';
    li.dataset.id = link.id;

    const linkBtn = document.createElement('button');
    linkBtn.className   = 'link-btn';
    linkBtn.textContent = link.label;
    linkBtn.setAttribute('aria-label', `Open ${link.label} in new tab`);
    linkBtn.addEventListener('click', () => window.open(link.url, '_blank'));

    const deleteBtn = document.createElement('button');
    deleteBtn.className   = 'btn-icon btn-danger';
    deleteBtn.textContent = '🗑️';
    deleteBtn.setAttribute('aria-label', `Delete ${link.label}`);
    deleteBtn.addEventListener('click', () => this.deleteLink(link.id));

    li.appendChild(linkBtn);
    li.appendChild(deleteBtn);

    return li;
  },

  /** Re-render the full links list */
  render() {
    const list = document.getElementById('links-list');
    if (!list) return;

    list.innerHTML = '';
    this.links.forEach(link => list.appendChild(this.renderLink(link)));
  },

  /** Load persisted links, render, and bind the add-link form */
  init() {
    this.links = StorageManager.load(StorageManager.KEYS.LINKS, []);
    this.render();

    const labelInput = document.getElementById('link-label-input');
    const urlInput   = document.getElementById('link-url-input');
    const addBtn     = document.getElementById('link-add-btn');

    if (labelInput || urlInput) {
      const clearErr = () => {
        const errEl = document.getElementById('link-error');
        if (errEl) errEl.textContent = '';
      };
      if (labelInput) labelInput.addEventListener('input', clearErr);
      if (urlInput)   urlInput.addEventListener('input', clearErr);
    }

    if (addBtn && labelInput && urlInput) {
      addBtn.addEventListener('click', () => {
        this.addLink(labelInput.value, urlInput.value);
        // Clear inputs on success (error check: error element is empty)
        const errEl = document.getElementById('link-error');
        if (!errEl || errEl.textContent === '') {
          labelInput.value = '';
          urlInput.value   = '';
        }
      });
    }
  },
};

/* ---------------------------------------------------------
   App — Orchestrator
   Initialises all modules on DOMContentLoaded
   --------------------------------------------------------- */
const App = {
  init() {
    ThemeManager.init();
    GreetingWidget.init();
    FocusTimer.init();
    TodoList.init();
    QuickLinks.init();
  },
};

document.addEventListener('DOMContentLoaded', () => App.init());

/* ---------------------------------------------------------
   CommonJS exports — only active in Node.js / Jest
   --------------------------------------------------------- */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    StorageManager,
    ThemeManager,
    GreetingWidget,
    FocusTimer,
    TodoList,
    QuickLinks,
    App,
  };
}
