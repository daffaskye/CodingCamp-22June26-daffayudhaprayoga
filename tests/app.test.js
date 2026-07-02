/**
 * Test suite for Todo-List Life Dashboard (js/app.js)
 * Uses Jest (jsdom) + fast-check for property-based tests.
 *
 * Feature: todo-list-life-dashboard
 */

'use strict';

const fc = require('fast-check');
const {
  StorageManager,
  ThemeManager,
  GreetingWidget,
  FocusTimer,
  TodoList,
  QuickLinks,
} = require('../js/app.js');

/* =========================================================
   Test helpers
   ========================================================= */

/** Reset jsdom localStorage between tests */
function clearStorage() {
  localStorage.clear();
}

/** Build a minimal DOM so widget methods can find their elements */
function setupDOM() {
  document.body.innerHTML = `
    <button id="theme-toggle"></button>
    <p id="greeting-text"></p>
    <h1 id="greeting-name"></h1>
    <p id="clock-time"></p>
    <p id="clock-date"></p>
    <input id="name-input" />
    <button id="name-save-btn"></button>
    <span id="name-error"></span>
    <p id="timer-display"></p>
    <button id="timer-start-btn"></button>
    <button id="timer-stop-btn"></button>
    <button id="timer-reset-btn"></button>
    <input id="duration-input" type="number" />
    <button id="duration-save-btn"></button>
    <span id="duration-error"></span>
    <input id="task-input" />
    <button id="task-add-btn"></button>
    <span id="task-error"></span>
    <ul id="task-list"></ul>
    <span id="todo-count"></span>
    <input id="link-label-input" />
    <input id="link-url-input" />
    <button id="link-add-btn"></button>
    <span id="link-error"></span>
    <ul id="links-list"></ul>
  `;
}

/** Reset a module's mutable state to its defaults */
function resetModules() {
  // ThemeManager
  ThemeManager.current = 'light';

  // GreetingWidget
  GreetingWidget.userName = 'Friend';
  if (GreetingWidget.intervalId) {
    clearInterval(GreetingWidget.intervalId);
    GreetingWidget.intervalId = null;
  }

  // FocusTimer
  FocusTimer.configured = 25;
  FocusTimer.remaining  = 1500;
  FocusTimer.running    = false;
  if (FocusTimer.intervalId) {
    clearInterval(FocusTimer.intervalId);
    FocusTimer.intervalId = null;
  }

  // TodoList
  TodoList.tasks = [];

  // QuickLinks
  QuickLinks.links = [];
}

beforeEach(() => {
  clearStorage();
  setupDOM();
  resetModules();
});

afterEach(() => {
  // Clean up any running intervals
  if (GreetingWidget.intervalId) clearInterval(GreetingWidget.intervalId);
  if (FocusTimer.intervalId) clearInterval(FocusTimer.intervalId);
  jest.useRealTimers();
});

/* =========================================================
   StorageManager — Unit Tests
   ========================================================= */
describe('StorageManager', () => {
  test('save and load a string', () => {
    StorageManager.save('testKey', 'hello');
    expect(StorageManager.load('testKey', null)).toBe('hello');
  });

  test('save and load a number', () => {
    StorageManager.save('numKey', 42);
    expect(StorageManager.load('numKey', 0)).toBe(42);
  });

  test('save and load an array', () => {
    const arr = [{ id: '1', text: 'task' }];
    StorageManager.save('arrKey', arr);
    expect(StorageManager.load('arrKey', [])).toEqual(arr);
  });

  test('returns fallback for missing key', () => {
    expect(StorageManager.load('nonExistentKey', 'fallback')).toBe('fallback');
  });

  test('returns fallback for malformed JSON', () => {
    localStorage.setItem('badKey', '{not valid json}');
    expect(StorageManager.load('badKey', 'safe')).toBe('safe');
  });

  test('returns fallback for null stored value', () => {
    localStorage.setItem('nullKey', 'null');
    // JSON.parse('null') === null — should return null (which is a valid JSON value)
    expect(StorageManager.load('nullKey', 'fallback')).toBeNull();
  });

  test('KEYS constants are defined', () => {
    expect(StorageManager.KEYS.USER_NAME).toBe('tldb_userName');
    expect(StorageManager.KEYS.TIMER_DURATION).toBe('tldb_timerDuration');
    expect(StorageManager.KEYS.TASKS).toBe('tldb_tasks');
    expect(StorageManager.KEYS.LINKS).toBe('tldb_links');
    expect(StorageManager.KEYS.THEME).toBe('tldb_theme');
  });
});

/* =========================================================
   Property 23: StorageManager Serialization Round Trip
   Validates: Requirements 6.2, 6.3
   ========================================================= */
describe('Property 23: StorageManager serialization round trip', () => {
  test('any JSON-serializable value survives save→load intact', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 23:
     * For any valid JS value, save then load returns a deeply equal value.
     * Validates: Requirements 6.2, 6.3
     */
    fc.assert(
      fc.property(
        fc.jsonValue(),
        (value) => {
          const key = 'pbt_roundtrip';
          StorageManager.save(key, value);
          const loaded = StorageManager.load(key, undefined);
          expect(loaded).toEqual(value);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   Property 24: Malformed Storage Returns Fallback Without Throwing
   Validates: Requirements 6.4
   ========================================================= */
describe('Property 24: Malformed storage returns fallback', () => {
  test('non-JSON strings return fallback without throwing', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 24:
     * Non-JSON stored values return fallback, no exception thrown.
     * Validates: Requirements 6.4
     */
    fc.assert(
      fc.property(
        fc.string().filter(s => {
          try { JSON.parse(s); return false; } catch { return true; }
        }),
        (badString) => {
          localStorage.setItem('malformed', badString);
          const result = StorageManager.load('malformed', 'FALLBACK');
          expect(result).toBe('FALLBACK');
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   GreetingWidget.formatTime — Unit + Property
   ========================================================= */
describe('GreetingWidget.formatTime', () => {
  test('pads single-digit hours and minutes', () => {
    expect(GreetingWidget.formatTime(9, 5)).toBe('09:05');
  });

  test('does not pad double-digit values', () => {
    expect(GreetingWidget.formatTime(14, 30)).toBe('14:30');
  });

  test('midnight is 00:00', () => {
    expect(GreetingWidget.formatTime(0, 0)).toBe('00:00');
  });

  test('23:59 formats correctly', () => {
    expect(GreetingWidget.formatTime(23, 59)).toBe('23:59');
  });
});

/* =========================================================
   Property 1: Time Formatter Output Format
   Validates: Requirements 1.1
   ========================================================= */
describe('Property 1: Time formatter output format', () => {
  test('formatTime(h, m) always returns HH:MM pattern', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 1:
     * For any hour (0–23) and minute (0–59), formatTime produces "HH:MM".
     * Validates: Requirements 1.1
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 23 }),
        fc.integer({ min: 0, max: 59 }),
        (hour, minute) => {
          const result = GreetingWidget.formatTime(hour, minute);
          expect(result).toMatch(/^\d{2}:\d{2}$/);
          const [hh, mm] = result.split(':').map(Number);
          expect(hh).toBe(hour);
          expect(mm).toBe(minute);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   GreetingWidget.formatDate — Unit + Property
   ========================================================= */
describe('GreetingWidget.formatDate', () => {
  test('returns a non-empty string', () => {
    expect(typeof GreetingWidget.formatDate(new Date())).toBe('string');
    expect(GreetingWidget.formatDate(new Date()).length).toBeGreaterThan(0);
  });

  test('contains 4-digit year', () => {
    const str = GreetingWidget.formatDate(new Date(2025, 5, 30));
    expect(str).toMatch(/2025/);
  });
});

/* =========================================================
   Property 2: Date Formatter Contains Valid Components
   Validates: Requirements 1.2
   ========================================================= */
describe('Property 2: Date formatter contains valid components', () => {
  const DAYS   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const MONTHS = ['January','February','March','April','May','June',
                  'July','August','September','October','November','December'];

  test('always contains weekday name, day number, month name, and 4-digit year', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 2:
     * For any Date, formatDate contains day-of-week, numeric day, month name, and year.
     * Validates: Requirements 1.2
     */
    fc.assert(
      fc.property(
        fc.date({ min: new Date('1970-01-01'), max: new Date('2099-12-31') }),
        (date) => {
          const result = GreetingWidget.formatDate(date);
          const hasDay   = DAYS.some(d => result.includes(d));
          const hasMonth = MONTHS.some(m => result.includes(m));
          const hasYear  = /\d{4}/.test(result);
          const hasNum   = /\d+/.test(result);
          expect(hasDay).toBe(true);
          expect(hasMonth).toBe(true);
          expect(hasYear).toBe(true);
          expect(hasNum).toBe(true);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   GreetingWidget.getGreeting — Unit Tests
   ========================================================= */
describe('GreetingWidget.getGreeting', () => {
  test('hour 5 → Good Morning', () => {
    expect(GreetingWidget.getGreeting(5)).toBe('Good Morning');
  });
  test('hour 11 → Good Morning', () => {
    expect(GreetingWidget.getGreeting(11)).toBe('Good Morning');
  });
  test('hour 12 → Good Afternoon', () => {
    expect(GreetingWidget.getGreeting(12)).toBe('Good Afternoon');
  });
  test('hour 17 → Good Afternoon', () => {
    expect(GreetingWidget.getGreeting(17)).toBe('Good Afternoon');
  });
  test('hour 18 → Good Evening', () => {
    expect(GreetingWidget.getGreeting(18)).toBe('Good Evening');
  });
  test('hour 20 → Good Evening', () => {
    expect(GreetingWidget.getGreeting(20)).toBe('Good Evening');
  });
  test('hour 21 → Good Night', () => {
    expect(GreetingWidget.getGreeting(21)).toBe('Good Night');
  });
  test('hour 0 → Good Night', () => {
    expect(GreetingWidget.getGreeting(0)).toBe('Good Night');
  });
  test('hour 4 → Good Night', () => {
    expect(GreetingWidget.getGreeting(4)).toBe('Good Night');
  });
  test('hour 23 → Good Night', () => {
    expect(GreetingWidget.getGreeting(23)).toBe('Good Night');
  });
});

/* =========================================================
   Property 3: Greeting Range Coverage
   Validates: Requirements 1.3, 1.4, 1.5, 1.6
   ========================================================= */
describe('Property 3: Greeting range coverage', () => {
  test('every hour 0–23 maps to exactly one valid greeting', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 3:
     * For any hour in [0,23], getGreeting returns exactly one of the four greetings.
     * Validates: Requirements 1.3, 1.4, 1.5, 1.6
     */
    const valid = new Set(['Good Morning', 'Good Afternoon', 'Good Evening', 'Good Night']);
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 23 }),
        (hour) => {
          const greeting = GreetingWidget.getGreeting(hour);
          expect(valid.has(greeting)).toBe(true);

          // Check correct bucket
          if (hour >= 5  && hour <= 11) expect(greeting).toBe('Good Morning');
          if (hour >= 12 && hour <= 17) expect(greeting).toBe('Good Afternoon');
          if (hour >= 18 && hour <= 20) expect(greeting).toBe('Good Evening');
          if (hour >= 21 || hour <= 4)  expect(greeting).toBe('Good Night');
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   GreetingWidget.saveName / init — Unit Tests
   ========================================================= */
describe('GreetingWidget name persistence', () => {
  test('default name is "Friend" when LS is empty', () => {
    GreetingWidget.init();
    expect(document.getElementById('greeting-name').textContent).toBe('Friend');
    clearInterval(GreetingWidget.intervalId);
  });

  test('saveName persists and renders the new name', () => {
    GreetingWidget.userName = 'Friend';
    GreetingWidget.saveName('Alice');
    expect(GreetingWidget.userName).toBe('Alice');
    expect(StorageManager.load(StorageManager.KEYS.USER_NAME, null)).toBe('Alice');
    expect(document.getElementById('greeting-name').textContent).toBe('Alice');
  });

  test('init loads previously saved name', () => {
    StorageManager.save(StorageManager.KEYS.USER_NAME, 'Bob');
    GreetingWidget.init();
    expect(GreetingWidget.userName).toBe('Bob');
    expect(document.getElementById('greeting-name').textContent).toBe('Bob');
    clearInterval(GreetingWidget.intervalId);
  });
});

/* =========================================================
   Property 4: Name Persistence Round Trip
   Validates: Requirements 1.7, 1.9, 1.10
   ========================================================= */
describe('Property 4: Name persistence round trip', () => {
  test('any non-empty name is stored and rendered correctly', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 4:
     * saveName(name) persists name; loading returns same name; greeting contains name.
     * Validates: Requirements 1.7, 1.9, 1.10
     */
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        (name) => {
          GreetingWidget.saveName(name);
          const stored = StorageManager.load(StorageManager.KEYS.USER_NAME, null);
          expect(stored).toBe(name);
          expect(document.getElementById('greeting-name').textContent).toBe(name);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   FocusTimer.formatTime — Unit Tests
   ========================================================= */
describe('FocusTimer.formatTime', () => {
  test('1500 seconds → "25:00"', () => {
    expect(FocusTimer.formatTime(1500)).toBe('25:00');
  });
  test('0 seconds → "00:00"', () => {
    expect(FocusTimer.formatTime(0)).toBe('00:00');
  });
  test('61 seconds → "01:01"', () => {
    expect(FocusTimer.formatTime(61)).toBe('01:01');
  });
  test('3600 seconds → "60:00"', () => {
    expect(FocusTimer.formatTime(3600)).toBe('60:00');
  });
  test('7200 seconds → "120:00"', () => {
    expect(FocusTimer.formatTime(7200)).toBe('120:00');
  });
});

/* =========================================================
   Property 5: Timer Display Format
   Validates: Requirements 2.1
   ========================================================= */
describe('Property 5: Timer display format', () => {
  test('formatTime(s) always returns MM:SS with correct values', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 5:
     * For any seconds in [0, 7200], formatTime returns "MM:SS" zero-padded.
     * Validates: Requirements 2.1
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 7200 }),
        (seconds) => {
          const result = FocusTimer.formatTime(seconds);
          expect(result).toMatch(/^\d{2,}:\d{2}$/);
          const [mm, ss] = result.split(':').map(Number);
          expect(mm).toBe(Math.floor(seconds / 60));
          expect(ss).toBe(seconds % 60);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   FocusTimer.reset — Unit Tests
   ========================================================= */
describe('FocusTimer.reset', () => {
  test('restores remaining to configured * 60', () => {
    FocusTimer.configured = 30;
    FocusTimer.remaining  = 100;
    FocusTimer.running    = false;
    FocusTimer.reset();
    expect(FocusTimer.remaining).toBe(1800);
    expect(FocusTimer.running).toBe(false);
  });

  test('stops a running timer', () => {
    FocusTimer.configured = 25;
    FocusTimer.running    = true;
    FocusTimer.intervalId = setInterval(() => {}, 9999);
    FocusTimer.reset();
    expect(FocusTimer.running).toBe(false);
    expect(FocusTimer.remaining).toBe(1500);
  });
});

/* =========================================================
   Property 6: Timer Reset Restores Configured Duration
   Validates: Requirements 2.5
   ========================================================= */
describe('Property 6: Timer reset restores configured duration', () => {
  test('reset() always sets remaining = configured * 60 and running = false', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 6:
     * For any configured duration (1–120), reset() restores state.
     * Validates: Requirements 2.5
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 120 }),
        (minutes) => {
          FocusTimer.configured = minutes;
          FocusTimer.remaining  = Math.floor(Math.random() * minutes * 60);
          FocusTimer.running    = Math.random() > 0.5;
          FocusTimer.reset();
          expect(FocusTimer.remaining).toBe(minutes * 60);
          expect(FocusTimer.running).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   FocusTimer.setDuration — Unit Tests
   ========================================================= */
describe('FocusTimer.setDuration', () => {
  test('sets configured duration and resets timer', () => {
    FocusTimer.configured = 25;
    FocusTimer.setDuration(45);
    expect(FocusTimer.configured).toBe(45);
    expect(FocusTimer.remaining).toBe(2700);
  });

  test('persists duration to Local Storage', () => {
    FocusTimer.setDuration(30);
    expect(StorageManager.load(StorageManager.KEYS.TIMER_DURATION, null)).toBe(30);
  });

  test('rejects 0 minutes and shows error', () => {
    FocusTimer.configured = 25;
    FocusTimer.setDuration(0);
    expect(FocusTimer.configured).toBe(25);
    expect(document.getElementById('duration-error').textContent).not.toBe('');
  });

  test('rejects 121 minutes', () => {
    FocusTimer.configured = 25;
    FocusTimer.setDuration(121);
    expect(FocusTimer.configured).toBe(25);
  });

  test('rejects negative values', () => {
    FocusTimer.configured = 25;
    FocusTimer.setDuration(-5);
    expect(FocusTimer.configured).toBe(25);
  });

  test('accepts boundary values 1 and 120', () => {
    FocusTimer.setDuration(1);
    expect(FocusTimer.configured).toBe(1);
    FocusTimer.setDuration(120);
    expect(FocusTimer.configured).toBe(120);
  });

  test('default duration is 25 when LS is empty', () => {
    FocusTimer.init();
    expect(FocusTimer.configured).toBe(25);
    expect(FocusTimer.remaining).toBe(1500);
  });
});

/* =========================================================
   Property 7: Valid Duration Persistence Round Trip
   Validates: Requirements 2.7, 2.9
   ========================================================= */
describe('Property 7: Valid duration persistence round trip', () => {
  test('setDuration(m) persists m and sets configured = m', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 7:
     * For any m in [1,120], setDuration saves m to LS and sets configured.
     * Validates: Requirements 2.7, 2.9
     */
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 120 }),
        (minutes) => {
          FocusTimer.setDuration(minutes);
          expect(FocusTimer.configured).toBe(minutes);
          expect(FocusTimer.remaining).toBe(minutes * 60);
          const stored = StorageManager.load(StorageManager.KEYS.TIMER_DURATION, null);
          expect(stored).toBe(minutes);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   Property 8: Invalid Duration Is Rejected
   Validates: Requirements 2.8
   ========================================================= */
describe('Property 8: Invalid duration is rejected', () => {
  test('values outside [1,120] leave configured unchanged', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 8:
     * Values ≤0 or ≥121 are rejected; configured and LS stay unchanged.
     * Validates: Requirements 2.8
     */
    fc.assert(
      fc.property(
        fc.oneof(
          fc.integer({ max: 0 }),
          fc.integer({ min: 121 })
        ),
        (invalid) => {
          const before = FocusTimer.configured;
          StorageManager.save(StorageManager.KEYS.TIMER_DURATION, before);
          FocusTimer.setDuration(invalid);
          expect(FocusTimer.configured).toBe(before);
          expect(StorageManager.load(StorageManager.KEYS.TIMER_DURATION, null)).toBe(before);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   TodoList.addTask — Unit Tests
   ========================================================= */
describe('TodoList.addTask', () => {
  test('adds a task with correct defaults', () => {
    TodoList.addTask('Buy milk');
    expect(TodoList.tasks).toHaveLength(1);
    expect(TodoList.tasks[0].text).toBe('Buy milk');
    expect(TodoList.tasks[0].completed).toBe(false);
    expect(typeof TodoList.tasks[0].id).toBe('string');
    expect(typeof TodoList.tasks[0].createdAt).toBe('number');
  });

  test('trims leading/trailing whitespace from text', () => {
    TodoList.addTask('  Learn JavaScript  ');
    expect(TodoList.tasks[0].text).toBe('Learn JavaScript');
  });

  test('rejects empty string', () => {
    TodoList.addTask('');
    expect(TodoList.tasks).toHaveLength(0);
    expect(document.getElementById('task-error').textContent).not.toBe('');
  });

  test('rejects whitespace-only string', () => {
    TodoList.addTask('   ');
    expect(TodoList.tasks).toHaveLength(0);
  });

  test('persists tasks to Local Storage', () => {
    TodoList.addTask('Task 1');
    const stored = StorageManager.load(StorageManager.KEYS.TASKS, []);
    expect(stored).toHaveLength(1);
    expect(stored[0].text).toBe('Task 1');
  });
});

/* =========================================================
   Property 9: Valid Task Addition
   Validates: Requirements 3.1
   ========================================================= */
describe('Property 9: Valid task addition', () => {
  test('non-empty/non-whitespace text increases task list by 1', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 9:
     * addTask(text) with valid text adds exactly one task with completed=false.
     * Validates: Requirements 3.1
     */
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }).filter(s => s.trim().length > 0),
        (text) => {
          const before = TodoList.tasks.length;
          TodoList.addTask(text);
          expect(TodoList.tasks).toHaveLength(before + 1);
          const added = TodoList.tasks[TodoList.tasks.length - 1];
          expect(added.text).toBe(text.trim());
          expect(added.completed).toBe(false);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   Property 10: Whitespace Task Rejection
   Validates: Requirements 3.2
   ========================================================= */
describe('Property 10: Whitespace task rejection', () => {
  test('whitespace-only strings never add a task', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 10:
     * addTask with only whitespace does not change the task list.
     * Validates: Requirements 3.2
     */
    fc.assert(
      fc.property(
        fc.stringOf(fc.constantFrom(' ', '\t', '\n')),
        (ws) => {
          const before = [...TodoList.tasks];
          TodoList.addTask(ws);
          expect(TodoList.tasks).toHaveLength(before.length);
          expect(TodoList.tasks).toEqual(before);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   Property 11: Task List Persistence Round Trip
   Validates: Requirements 3.3, 3.4
   ========================================================= */
describe('Property 11: Task list persistence round trip', () => {
  test('after mutations, LS matches in-memory tasks', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 11:
     * After saveTasks(), LS equals JSON.stringify(tasks); loading restores same array.
     * Validates: Requirements 3.3, 3.4
     */
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id:        fc.string({ minLength: 1 }),
            text:      fc.string({ minLength: 1 }),
            completed: fc.boolean(),
            createdAt: fc.integer({ min: 0 }),
          }),
          { maxLength: 10 }
        ),
        (tasks) => {
          TodoList.tasks = tasks;
          TodoList.saveTasks();
          const stored = StorageManager.load(StorageManager.KEYS.TASKS, null);
          expect(stored).toEqual(tasks);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   TodoList.toggleTask — Unit Tests
   ========================================================= */
describe('TodoList.toggleTask', () => {
  test('toggles incomplete → complete', () => {
    TodoList.addTask('Test task');
    const id = TodoList.tasks[0].id;
    TodoList.toggleTask(id);
    expect(TodoList.tasks[0].completed).toBe(true);
  });

  test('toggles complete → incomplete', () => {
    TodoList.addTask('Test task');
    const id = TodoList.tasks[0].id;
    TodoList.toggleTask(id);
    TodoList.toggleTask(id);
    expect(TodoList.tasks[0].completed).toBe(false);
  });

  test('ignores unknown id gracefully', () => {
    TodoList.addTask('Test task');
    expect(() => TodoList.toggleTask('nonexistent')).not.toThrow();
    expect(TodoList.tasks).toHaveLength(1);
  });
});

/* =========================================================
   Property 12: Toggle Completed Is a Round Trip
   Validates: Requirements 3.5, 3.6
   ========================================================= */
describe('Property 12: Toggle completed round trip', () => {
  test('two toggles restore original completed state', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 12:
     * toggleTask(id) twice returns task to its original completed state.
     * Validates: Requirements 3.5, 3.6
     */
    fc.assert(
      fc.property(
        fc.boolean(),
        (initialCompleted) => {
          TodoList.tasks = [{
            id:        'test-id',
            text:      'Test',
            completed: initialCompleted,
            createdAt: 0,
          }];

          const before = TodoList.tasks[0].completed;
          TodoList.toggleTask('test-id');
          expect(TodoList.tasks[0].completed).toBe(!before);
          TodoList.toggleTask('test-id');
          expect(TodoList.tasks[0].completed).toBe(before);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   TodoList.editTask — Unit Tests
   ========================================================= */
describe('TodoList.editTask', () => {
  test('updates task text with valid input', () => {
    TodoList.addTask('Original');
    const id = TodoList.tasks[0].id;
    TodoList.editTask(id, 'Updated');
    expect(TodoList.tasks[0].text).toBe('Updated');
  });

  test('trims whitespace from new text', () => {
    TodoList.addTask('Original');
    const id = TodoList.tasks[0].id;
    TodoList.editTask(id, '  Trimmed  ');
    expect(TodoList.tasks[0].text).toBe('Trimmed');
  });

  test('does not change id, completed, or createdAt', () => {
    TodoList.addTask('Original');
    const id        = TodoList.tasks[0].id;
    const createdAt = TodoList.tasks[0].createdAt;
    TodoList.toggleTask(id); // set completed = true
    TodoList.editTask(id, 'Changed');
    expect(TodoList.tasks[0].id).toBe(id);
    expect(TodoList.tasks[0].completed).toBe(true);
    expect(TodoList.tasks[0].createdAt).toBe(createdAt);
  });

  test('rejects empty text', () => {
    TodoList.addTask('Original');
    const id = TodoList.tasks[0].id;
    TodoList.editTask(id, '');
    expect(TodoList.tasks[0].text).toBe('Original');
  });

  test('rejects whitespace-only text', () => {
    TodoList.addTask('Original');
    const id = TodoList.tasks[0].id;
    TodoList.editTask(id, '   ');
    expect(TodoList.tasks[0].text).toBe('Original');
  });
});

/* =========================================================
   Property 13: Valid Task Edit Updates Text
   Validates: Requirements 3.8
   ========================================================= */
describe('Property 13: Valid task edit updates text', () => {
  test('non-empty newText updates task.text, leaves other fields intact', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 13:
     * editTask(id, newText) updates text only; id, completed, createdAt unchanged.
     * Validates: Requirements 3.8
     */
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }).filter(s => s.trim().length > 0),
        fc.boolean(),
        (newText, initialCompleted) => {
          TodoList.tasks = [{
            id:        'edit-id',
            text:      'original',
            completed: initialCompleted,
            createdAt: 12345,
          }];

          TodoList.editTask('edit-id', newText);
          const t = TodoList.tasks[0];
          expect(t.text).toBe(newText.trim());
          expect(t.id).toBe('edit-id');
          expect(t.completed).toBe(initialCompleted);
          expect(t.createdAt).toBe(12345);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   Property 14: Whitespace Edit Is Rejected
   Validates: Requirements 3.9
   ========================================================= */
describe('Property 14: Whitespace edit is rejected', () => {
  test('whitespace-only newText does not change task.text', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 14:
     * editTask with whitespace-only text leaves task.text unchanged.
     * Validates: Requirements 3.9
     */
    fc.assert(
      fc.property(
        fc.stringOf(fc.constantFrom(' ', '\t', '\n')),
        (ws) => {
          TodoList.tasks = [{
            id:        'ws-edit-id',
            text:      'original text',
            completed: false,
            createdAt: 0,
          }];

          TodoList.editTask('ws-edit-id', ws);
          expect(TodoList.tasks[0].text).toBe('original text');
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   TodoList.deleteTask — Unit Tests
   ========================================================= */
describe('TodoList.deleteTask', () => {
  test('removes the specified task', () => {
    TodoList.addTask('Task A');
    TodoList.addTask('Task B');
    const idA = TodoList.tasks[0].id;
    TodoList.deleteTask(idA);
    expect(TodoList.tasks).toHaveLength(1);
    expect(TodoList.tasks[0].text).toBe('Task B');
  });

  test('no task with deleted id remains', () => {
    TodoList.addTask('Remove me');
    const id = TodoList.tasks[0].id;
    TodoList.deleteTask(id);
    expect(TodoList.tasks.find(t => t.id === id)).toBeUndefined();
  });

  test('handles deletion from empty list gracefully', () => {
    expect(() => TodoList.deleteTask('nonexistent')).not.toThrow();
  });
});

/* =========================================================
   Property 15: Task Delete Removes From List
   Validates: Requirements 3.10
   ========================================================= */
describe('Property 15: Task delete removes from list', () => {
  test('deleteTask(id) removes exactly one task with that id', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 15:
     * deleteTask(id) removes the task; list length decreases by 1.
     * Validates: Requirements 3.10
     */
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id:        fc.uuidV(4),
            text:      fc.string({ minLength: 1 }),
            completed: fc.boolean(),
            createdAt: fc.integer({ min: 0 }),
          }),
          { minLength: 1, maxLength: 10 }
        ),
        fc.nat(),
        (tasks, indexSeed) => {
          // Ensure unique IDs
          const seen = new Set();
          const uniqueTasks = tasks.filter(t => {
            if (seen.has(t.id)) return false;
            seen.add(t.id);
            return true;
          });
          if (uniqueTasks.length === 0) return;

          TodoList.tasks = [...uniqueTasks];
          const idx    = indexSeed % uniqueTasks.length;
          const target = uniqueTasks[idx];
          const before = uniqueTasks.length;

          TodoList.deleteTask(target.id);

          expect(TodoList.tasks).toHaveLength(before - 1);
          expect(TodoList.tasks.find(t => t.id === target.id)).toBeUndefined();
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   TodoList.render — incomplete count
   ========================================================= */
describe('TodoList incomplete count display', () => {
  test('counter shows 0 tasks left for empty list', () => {
    TodoList.render();
    expect(document.getElementById('todo-count').textContent).toBe('0 tasks left');
  });

  test('counter reflects actual incomplete count', () => {
    TodoList.tasks = [
      { id: '1', text: 'A', completed: false, createdAt: 0 },
      { id: '2', text: 'B', completed: true,  createdAt: 0 },
      { id: '3', text: 'C', completed: false, createdAt: 0 },
    ];
    TodoList.render();
    expect(document.getElementById('todo-count').textContent).toBe('2 tasks left');
  });

  test('counter shows "1 task left" (singular)', () => {
    TodoList.tasks = [
      { id: '1', text: 'A', completed: false, createdAt: 0 },
    ];
    TodoList.render();
    expect(document.getElementById('todo-count').textContent).toBe('1 task left');
  });
});

/* =========================================================
   Property 16: Incomplete Task Count Is Accurate
   Validates: Requirements 3.11
   ========================================================= */
describe('Property 16: Incomplete task count is accurate', () => {
  test('rendered counter equals tasks.filter(!completed).length', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 16:
     * Counter equals exactly the number of incomplete tasks.
     * Validates: Requirements 3.11
     */
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id:        fc.string({ minLength: 1 }),
            text:      fc.string({ minLength: 1 }),
            completed: fc.boolean(),
            createdAt: fc.integer({ min: 0 }),
          }),
          { maxLength: 20 }
        ),
        (tasks) => {
          TodoList.tasks = tasks;
          TodoList.render();
          const expected = tasks.filter(t => !t.completed).length;
          const countEl  = document.getElementById('todo-count');
          const text     = countEl ? countEl.textContent : '';
          expect(text).toContain(String(expected));
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   TodoList — init loads from Local Storage
   ========================================================= */
describe('TodoList.init', () => {
  test('loads empty array when LS has no tasks', () => {
    TodoList.init();
    expect(TodoList.tasks).toEqual([]);
  });

  test('loads previously saved tasks', () => {
    const saved = [{ id: '1', text: 'Saved', completed: false, createdAt: 0 }];
    StorageManager.save(StorageManager.KEYS.TASKS, saved);
    TodoList.init();
    expect(TodoList.tasks).toEqual(saved);
  });
});

/* =========================================================
   QuickLinks.validateUrl — Unit Tests
   ========================================================= */
describe('QuickLinks.validateUrl', () => {
  test('accepts http:// URLs', () => {
    expect(QuickLinks.validateUrl('http://example.com')).toBe(true);
  });

  test('accepts https:// URLs', () => {
    expect(QuickLinks.validateUrl('https://example.com')).toBe(true);
  });

  test('rejects ftp:// URLs', () => {
    expect(QuickLinks.validateUrl('ftp://example.com')).toBe(false);
  });

  test('rejects plain domain', () => {
    expect(QuickLinks.validateUrl('example.com')).toBe(false);
  });

  test('rejects empty string', () => {
    expect(QuickLinks.validateUrl('')).toBe(false);
  });

  test('rejects non-string', () => {
    expect(QuickLinks.validateUrl(null)).toBe(false);
    expect(QuickLinks.validateUrl(undefined)).toBe(false);
    expect(QuickLinks.validateUrl(42)).toBe(false);
  });
});

/* =========================================================
   QuickLinks.addLink — Unit Tests
   ========================================================= */
describe('QuickLinks.addLink', () => {
  test('adds a link with valid label and URL', () => {
    QuickLinks.addLink('GitHub', 'https://github.com');
    expect(QuickLinks.links).toHaveLength(1);
    expect(QuickLinks.links[0].label).toBe('GitHub');
    expect(QuickLinks.links[0].url).toBe('https://github.com');
  });

  test('rejects empty label', () => {
    QuickLinks.addLink('', 'https://github.com');
    expect(QuickLinks.links).toHaveLength(0);
    expect(document.getElementById('link-error').textContent).not.toBe('');
  });

  test('rejects whitespace-only label', () => {
    QuickLinks.addLink('   ', 'https://github.com');
    expect(QuickLinks.links).toHaveLength(0);
  });

  test('rejects invalid URL', () => {
    QuickLinks.addLink('Test', 'notaurl');
    expect(QuickLinks.links).toHaveLength(0);
    expect(document.getElementById('link-error').textContent).not.toBe('');
  });

  test('persists links to Local Storage', () => {
    QuickLinks.addLink('Example', 'https://example.com');
    const stored = StorageManager.load(StorageManager.KEYS.LINKS, []);
    expect(stored).toHaveLength(1);
    expect(stored[0].label).toBe('Example');
  });
});

/* =========================================================
   Property 17: Valid Link Addition
   Validates: Requirements 4.1
   ========================================================= */
describe('Property 17: Valid link addition', () => {
  test('valid URL + non-empty label increases links list by 1', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 17:
     * addLink(label, url) with valid args adds exactly one link item.
     * Validates: Requirements 4.1
     */
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }).filter(s => s.trim().length > 0),
        fc.oneof(
          fc.webUrl({ validSchemes: ['http', 'https'] }),
          fc.constant('https://example.com'),
          fc.constant('http://test.org')
        ),
        (label, url) => {
          const before = QuickLinks.links.length;
          QuickLinks.addLink(label, url);
          expect(QuickLinks.links).toHaveLength(before + 1);
          const added = QuickLinks.links[QuickLinks.links.length - 1];
          expect(added.label).toBe(label.trim());
          expect(added.url).toBe(url.trim());
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   Property 18: Invalid URL Rejection
   Validates: Requirements 4.2
   ========================================================= */
describe('Property 18: Invalid URL rejection', () => {
  test('URLs not starting with http:// or https:// are rejected', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 18:
     * addLink with invalid URL does not add a link.
     * Validates: Requirements 4.2
     */
    fc.assert(
      fc.property(
        fc.string().filter(s => !s.startsWith('http://') && !s.startsWith('https://')),
        (invalidUrl) => {
          const before = QuickLinks.links.length;
          QuickLinks.addLink('Label', invalidUrl);
          expect(QuickLinks.links).toHaveLength(before);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   Property 19: Empty Label Rejection
   Validates: Requirements 4.3
   ========================================================= */
describe('Property 19: Empty label rejection', () => {
  test('whitespace-only label never adds a link', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 19:
     * addLink with whitespace-only label does not add a link.
     * Validates: Requirements 4.3
     */
    fc.assert(
      fc.property(
        fc.stringOf(fc.constantFrom(' ', '\t', '\n')),
        (ws) => {
          const before = QuickLinks.links.length;
          QuickLinks.addLink(ws, 'https://example.com');
          expect(QuickLinks.links).toHaveLength(before);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   QuickLinks.deleteLink — Unit Tests
   ========================================================= */
describe('QuickLinks.deleteLink', () => {
  test('removes the specified link', () => {
    QuickLinks.addLink('A', 'https://a.com');
    QuickLinks.addLink('B', 'https://b.com');
    const idA = QuickLinks.links[0].id;
    QuickLinks.deleteLink(idA);
    expect(QuickLinks.links).toHaveLength(1);
    expect(QuickLinks.links[0].label).toBe('B');
  });

  test('no link with deleted id remains', () => {
    QuickLinks.addLink('Test', 'https://test.com');
    const id = QuickLinks.links[0].id;
    QuickLinks.deleteLink(id);
    expect(QuickLinks.links.find(l => l.id === id)).toBeUndefined();
  });
});

/* =========================================================
   Property 20: Link Delete Removes From List
   Validates: Requirements 4.6
   ========================================================= */
describe('Property 20: Link delete removes from list', () => {
  test('deleteLink(id) removes exactly one link with that id', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 20:
     * deleteLink(id) removes the link; list length decreases by 1.
     * Validates: Requirements 4.6
     */
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            id:    fc.uuidV(4),
            label: fc.string({ minLength: 1 }),
            url:   fc.constant('https://example.com'),
          }),
          { minLength: 1, maxLength: 10 }
        ),
        fc.nat(),
        (links, indexSeed) => {
          // Ensure unique IDs
          const seen = new Set();
          const uniqueLinks = links.filter(l => {
            if (seen.has(l.id)) return false;
            seen.add(l.id);
            return true;
          });
          if (uniqueLinks.length === 0) return;

          QuickLinks.links = [...uniqueLinks];
          const idx    = indexSeed % uniqueLinks.length;
          const target = uniqueLinks[idx];
          const before = uniqueLinks.length;

          QuickLinks.deleteLink(target.id);

          expect(QuickLinks.links).toHaveLength(before - 1);
          expect(QuickLinks.links.find(l => l.id === target.id)).toBeUndefined();
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   QuickLinks.init — Unit Tests
   ========================================================= */
describe('QuickLinks.init', () => {
  test('loads empty array when LS has no links', () => {
    QuickLinks.init();
    expect(QuickLinks.links).toEqual([]);
  });

  test('loads previously saved links', () => {
    const saved = [{ id: '1', label: 'Test', url: 'https://test.com' }];
    StorageManager.save(StorageManager.KEYS.LINKS, saved);
    QuickLinks.init();
    expect(QuickLinks.links).toEqual(saved);
  });
});

/* =========================================================
   ThemeManager — Unit Tests
   ========================================================= */
describe('ThemeManager', () => {
  test('init applies light mode by default (no LS value)', () => {
    ThemeManager.init();
    expect(ThemeManager.current).toBe('light');
    expect(document.body.classList.contains('dark')).toBe(false);
  });

  test('init loads saved dark theme from LS', () => {
    StorageManager.save(StorageManager.KEYS.THEME, 'dark');
    ThemeManager.init();
    expect(ThemeManager.current).toBe('dark');
    expect(document.body.classList.contains('dark')).toBe(true);
  });

  test('toggle flips from light to dark', () => {
    ThemeManager.current = 'light';
    ThemeManager.apply('light');
    ThemeManager.toggle();
    expect(ThemeManager.current).toBe('dark');
    expect(document.body.classList.contains('dark')).toBe(true);
  });

  test('toggle flips from dark to light', () => {
    ThemeManager.current = 'dark';
    ThemeManager.apply('dark');
    ThemeManager.toggle();
    expect(ThemeManager.current).toBe('light');
    expect(document.body.classList.contains('dark')).toBe(false);
  });

  test('toggle persists new theme to LS', () => {
    ThemeManager.current = 'light';
    ThemeManager.toggle();
    expect(StorageManager.load(StorageManager.KEYS.THEME, null)).toBe('dark');
  });

  test('theme-toggle button exists in DOM', () => {
    expect(document.getElementById('theme-toggle')).not.toBeNull();
  });
});

/* =========================================================
   Property 21: Theme Toggle Is a Round Trip
   Validates: Requirements 5.2, 5.3
   ========================================================= */
describe('Property 21: Theme toggle round trip', () => {
  test('two toggles restore original theme and CSS class', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 21:
     * toggle() twice returns theme to original; single toggle produces opposite.
     * Validates: Requirements 5.2, 5.3
     */
    fc.assert(
      fc.property(
        fc.constantFrom('light', 'dark'),
        (initialTheme) => {
          ThemeManager.current = initialTheme;
          ThemeManager.apply(initialTheme);

          const before = ThemeManager.current;
          const beforeDark = document.body.classList.contains('dark');

          // Single toggle → opposite
          ThemeManager.toggle();
          expect(ThemeManager.current).not.toBe(before);
          expect(document.body.classList.contains('dark')).toBe(!beforeDark);

          // Second toggle → back to original
          ThemeManager.toggle();
          expect(ThemeManager.current).toBe(before);
          expect(document.body.classList.contains('dark')).toBe(beforeDark);
        }
      ),
      { numRuns: 100 }
    );
  });
});

/* =========================================================
   Property 22: Theme Persistence Round Trip
   Validates: Requirements 5.4, 5.5
   ========================================================= */
describe('Property 22: Theme persistence round trip', () => {
  test('after toggle, LS contains new theme; re-init applies same theme', () => {
    /**
     * Feature: todo-list-life-dashboard, Property 22:
     * After toggle, LS has new theme; re-initializing ThemeManager applies it.
     * Validates: Requirements 5.4, 5.5
     */
    fc.assert(
      fc.property(
        fc.constantFrom('light', 'dark'),
        (initialTheme) => {
          ThemeManager.current = initialTheme;
          ThemeManager.apply(initialTheme);
          StorageManager.save(StorageManager.KEYS.THEME, initialTheme);

          ThemeManager.toggle();
          const newTheme = ThemeManager.current;
          const storedTheme = StorageManager.load(StorageManager.KEYS.THEME, null);
          expect(storedTheme).toBe(newTheme);

          // Reset and re-init to simulate page reload
          ThemeManager.current = 'light';
          document.body.classList.remove('dark');
          ThemeManager.init();
          expect(ThemeManager.current).toBe(newTheme);
          expect(document.body.classList.contains('dark')).toBe(newTheme === 'dark');
        }
      ),
      { numRuns: 100 }
    );
  });
});
