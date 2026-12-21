'use strict';

const STORE = 'taskline-data';
const COLUMNS = ['To Do', 'In Progress', 'Review', 'Done'];
const PEOPLE = ['Aisha', 'Ben', 'Carla', 'Dev'];
const $ = selector => document.querySelector(selector);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Local calendar date (YYYY-MM-DD), offset by a number of days
function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

function sampleData() {
  const task = (title, description, project, status, priority, offset, assignee) =>
    ({ id: uid(), title, description, project, status, priority, due: day(offset), assignee });
  return {
    projects: [{ id: 'web', name: 'Website Redesign' }, { id: 'app', name: 'Mobile App' }, { id: 'mkt', name: 'Marketing' }],
    tasks: [
      task('Design homepage mockup', 'Desktop and mobile layouts for review.', 'web', 'In Progress', 'High', 3, 'Aisha'),
      task('Set up push notifications', 'Configure alerts for task reminders.', 'app', 'To Do', 'Medium', 10, 'Ben'),
      task('Write launch email', 'Draft the announcement for subscribers.', 'mkt', 'Review', 'Low', 5, 'Carla'),
      task('Fix login crash', 'App closes after a wrong password.', 'app', 'To Do', 'High', -2, 'Dev'),
      task('Audit page speed', 'Compress images and remove unused CSS.', 'web', 'Done', 'Medium', -4, 'Ben'),
      task('Plan social calendar', 'Schedule posts for next month.', 'mkt', 'To Do', 'Low', 14, 'Aisha')
    ]
  };
}

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(STORE));
    if (data && Array.isArray(data.tasks) && Array.isArray(data.projects)) return data;
  } catch (error) { console.warn('Could not read saved data', error); }
  return sampleData();
}

let state = load();

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); }
  catch (error) { console.warn('Could not save data', error); }
}

function commit() { save(); render(); }

const options = (items, selected) => items.map(([value, label]) =>
  `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`).join('');
const projectOptions = () => state.projects.map(p => [p.id, p.name]);
const projectName = id => state.projects.find(p => p.id === id)?.name || 'No project';
const isLate = t => t.status !== 'Done' && t.due < day();

function renderStats() {
  const done = state.tasks.filter(t => t.status === 'Done').length;
  const stats = [
    ['Total projects', state.projects.length],
    ['Active tasks', state.tasks.length - done],
    ['Completed tasks', done],
    ['Overdue tasks', state.tasks.filter(isLate).length]
  ];
  $('#stats').innerHTML = stats.map(([label, n], i) =>
    `<div class="stat${i === 3 && n ? ' alert' : ''}"><strong>${n}</strong>${label}</div>`).join('');

  $('#progress').innerHTML = state.projects.map(p => {
    const tasks = state.tasks.filter(t => t.project === p.id);
    const complete = tasks.filter(t => t.status === 'Done').length;
    return `<div class="bar"><span>${esc(p.name)}</span>
      <progress value="${complete}" max="${tasks.length || 1}" aria-label="${esc(p.name)} progress"></progress>
      <span>${complete} of ${tasks.length}</span></div>`;
  }).join('') || '<p class="empty">Add a project to track progress.</p>';
}

function card(t) {
  return `<article class="card ${esc(t.priority)}" draggable="true" data-id="${esc(t.id)}">
    <h3>${esc(t.title)}</h3><p>${esc(t.description)}</p>
    <div class="meta"><span>${esc(projectName(t.project))}</span><span>${esc(t.priority)} priority</span></div>
    <div class="meta">
      <span><img src="assets/avatars/${esc(t.assignee.toLowerCase())}.svg" alt="" width="24" height="24">${esc(t.assignee)}</span>
      <span class="${isLate(t) ? 'late' : ''}">${isLate(t) ? 'Overdue' : 'Due'} ${esc(t.due)}</span>
    </div>
    <div class="row"><button class="btn small" data-edit>Edit</button><button class="btn small" data-delete>Delete</button></div>
  </article>`;
}

function renderBoard() {
  const query = $('#search').value.trim().toLowerCase();
  const priority = $('#priorityFilter').value;
  const project = $('#projectFilter').value;
  const visible = state.tasks.filter(t => t.title.toLowerCase().includes(query)
    && (!priority || t.priority === priority) && (!project || t.project === project));
  $('#board').innerHTML = COLUMNS.map(column => {
    const tasks = visible.filter(t => t.status === column);
    return `<div class="column" data-status="${column}"><h2>${column}<span>${tasks.length}</span></h2>
      ${tasks.map(card).join('') || '<p class="empty">No tasks here. Drag one in.</p>'}</div>`;
  }).join('');
}

function render() {
  const current = $('#projectFilter').value;
  $('#projectFilter').innerHTML = options([['', 'All projects'], ...projectOptions()], current);
  renderStats();
  renderBoard();
  $('#projectList').innerHTML = state.projects.map(p => `<li data-id="${esc(p.id)}">
    <input value="${esc(p.name)}" maxlength="30" aria-label="Project name">
    <button class="btn small" data-remove>Delete</button></li>`).join('');
}

function openTask(task) {
  if (!state.projects.length) return $('#projectDialog').showModal();
  const form = $('#taskForm');
  form.reset();
  form.elements.project.innerHTML = options(projectOptions());
  const values = task || { id: '', title: '', description: '', project: state.projects[0].id, status: 'To Do', priority: 'Medium', due: day(7), assignee: PEOPLE[0] };
  for (const [key, value] of Object.entries(values)) form.elements[key].value = value;
  $('#formTitle').textContent = task ? 'Edit task' : 'New task';
  $('#taskDialog').showModal();
}

let pendingDelete = null;
function askDelete(message, action) {
  $('#confirmText').textContent = message;
  pendingDelete = action;
  $('#confirmDialog').showModal();
}

$('#taskForm').elements.status.innerHTML = options(COLUMNS.map(c => [c, c]));
$('#taskForm').elements.assignee.innerHTML = options(PEOPLE.map(p => [p, p]));
$('#newBtn').onclick = () => openTask();
$('#projectBtn').onclick = () => $('#projectDialog').showModal();
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
$('#confirmYes').onclick = () => { pendingDelete(); $('#confirmDialog').close(); commit(); };

$('#taskForm').onsubmit = event => {
  event.preventDefault();
  const task = Object.fromEntries(new FormData(event.target));
  task.title = task.title.trim();
  if (!task.title) return event.target.elements.title.focus();
  const index = state.tasks.findIndex(t => t.id === task.id);
  if (index >= 0) state.tasks[index] = task;
  else state.tasks.push({ ...task, id: uid() });
  $('#taskDialog').close();
  commit();
};

$('#projectForm').onsubmit = event => {
  event.preventDefault();
  const name = event.target.elements.name.value.trim();
  if (!name) return;
  state.projects.push({ id: uid(), name });
  event.target.reset();
  commit();
};

$('#projectList').onchange = event => {
  const project = state.projects.find(p => p.id === event.target.closest('li').dataset.id);
  project.name = event.target.value.trim() || project.name;
  commit();
};

$('#projectList').onclick = event => {
  if (!event.target.matches('[data-remove]')) return;
  const id = event.target.closest('li').dataset.id;
  askDelete(`Delete "${projectName(id)}" and all of its tasks?`, () => {
    state.projects = state.projects.filter(p => p.id !== id);
    state.tasks = state.tasks.filter(t => t.project !== id);
  });
};

const board = $('#board');
board.onclick = event => {
  const element = event.target.closest('.card');
  if (!element) return;
  const task = state.tasks.find(t => t.id === element.dataset.id);
  if (event.target.matches('[data-edit]')) openTask(task);
  if (event.target.matches('[data-delete]')) {
    askDelete(`Delete the task "${task.title}"?`, () => { state.tasks = state.tasks.filter(t => t.id !== task.id); });
  }
};

board.addEventListener('dragstart', event => {
  const element = event.target.closest('.card');
  if (!element) return;
  event.dataTransfer.setData('text/plain', element.dataset.id);
  element.classList.add('dragging');
});
board.addEventListener('dragend', () => renderBoard());
board.addEventListener('dragover', event => {
  const column = event.target.closest('.column');
  if (!column) return;
  event.preventDefault();
  board.querySelectorAll('.column').forEach(c => c.classList.toggle('over', c === column));
});
board.addEventListener('drop', event => {
  event.preventDefault();
  const column = event.target.closest('.column');
  const task = state.tasks.find(t => t.id === event.dataTransfer.getData('text/plain'));
  if (column && task) { task.status = column.dataset.status; commit(); }
});

$('#search').oninput = renderBoard;
$('#priorityFilter').onchange = renderBoard;
$('#projectFilter').onchange = renderBoard;

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('#themeBtn').textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
}
let savedTheme = null;
try { savedTheme = localStorage.getItem('taskline-theme'); } catch (error) { console.warn(error); }
setTheme(savedTheme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#themeBtn').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  try { localStorage.setItem('taskline-theme', next); } catch (error) { console.warn(error); }
};

save();
render();
