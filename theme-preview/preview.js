import { mountCalendar } from './calendar';
import { mountLocation } from './location.js';

const symbols = {
  box: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5"/>',
  monitor: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m3 17 6-6 4 4 3-3 5 5"/><circle cx="15.5" cy="7.5" r="1.5"/>',
  text: '<path d="M4 5h16M12 5v14m-4 0h8"/>',
  line: '<path d="M4 12h16"/>',
  tag: '<path d="M20 13 13 20l-9-9V4h7z"/><circle cx="8" cy="8" r="1"/>',
  chart: '<path d="M3 3v18h18M6 15l4-5 4 3 6-7"/>',
  receipt: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 7h8m-8 4h8m-8 4h5"/>',
  pie: '<path d="M12 3v9h9M21 15a9 9 0 1 1-12-12"/>',
  row: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/>',
  column: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 12h18"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-12 4h6"/>',
  map: '<path d="M19 9c0 5-7 11-7 11S5 14 5 9a7 7 0 1 1 14 0z"/><circle cx="12" cy="9" r="2"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 19v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2m1-14a3 3 0 0 1 0 6m2 2a5 5 0 0 1 3 4v2"/>',
  cart: '<path d="M2 4h3l2 11h12l2-8H6m2 8-1 3h12"/><circle cx="9" cy="21" r="1"/><circle cx="18" cy="21" r="1"/>',
  star: '<path d="M12 2c0 5 4 10 10 10-6 0-10 4-10 10 0-6-4-10-10-10 6 0 10-5 10-10z"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  bed: '<path d="M3 18v-8m18 8v-5a2 2 0 0 0-2-2H5m-2 5h18M8 11V8h4a2 2 0 0 1 2 2v1"/>',
  car: '<path d="m5 11 2-5h10l2 5m-14 0h14a2 2 0 0 1 2 2v4H3v-4a2 2 0 0 1 2-2zm1 6v2m12-2v2M6 14h2m8 0h2"/>',
  food: '<path d="M5 3v6m3-6v6m3-6v6c0 2-1 3-3 3s-3-1-3-3m3 3v9M17 3c-2 2-3 6-3 9h4m0-9v18"/>',
  ticket: '<path d="M3 8h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM15 9v2m0 3v2"/>',
  bottle: '<path d="M10 3h4m-4 1v4l-3 4v8h10v-8l-3-4V4M7 14h10"/>',
};

function icon(name) {
  return `<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${symbols[name]}</svg></span>`;
}

function previewIcon(name) {
  return `<img class="preview-flat-icon" src="/theme-preview/icons/${name}.png" alt="" width="24" height="24">`;
}

function image(file, alt = '', className = '') {
  return `<img class="${className}" src="../images/${file}" alt="${alt}">`;
}

const amountFormatter = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' });
const money = amount => amountFormatter.format(amount);
const products = [
  { name: '番茄', image: 'template-platform/tomato.webp', count: 2, unit: '份', price: 8, category: '生鲜' },
  { name: '鸡蛋', image: 'template-platform/eggs.webp', count: 2, unit: '盒', price: 18, category: '生鲜' },
  { name: '牛奶', count: 2, unit: '箱', price: 39, category: '乳品' },
  { name: '时蔬', image: 'template-platform/greens.webp', count: 3, unit: '份', price: 10, category: '生鲜' },
];
const tripExpenses = [['住宿', 480, 'bed'], ['交通', 200, 'car'], ['餐饮', 220, 'food'], ['温泉门票', 100, 'ticket']];
const outingExpenses = [['门票', 180, 'ticket'], ['零食饮品', 38, 'food']];

function card(title, glyph, content, className = '') {
  const artwork = glyph === 'cart' || glyph === 'receipt' ? previewIcon(glyph) : icon(glyph);
  return `<section class="card ${className}"><h3>${artwork}${title}</h3>${content}</section>`;
}

function expenseList(expenses) {
  const rows = expenses.map(([label, value, glyph]) => `<div><dt>${icon(glyph)}${label}</dt><dd>${money(value)}</dd></div>`).join('');
  return card('费用明细', 'receipt', `<dl class="expense-list">${rows}</dl>`);
}

function shoppingDetails() {
  const rows = products.map(({ name, image: file, count, unit, price }) => `
    <tr><td><div class="product">${file ? image(file) : icon('bottle')}${name}</div></td>
      <td>${count}${unit}</td><td>${money(price)}</td><td><strong>${money(count * price)}</strong></td></tr>`).join('');
  const categoryTotals = new Map();
  for (const { category, count, price } of products) {
    categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + count * price);
  }
  const summary = [...categoryTotals].map(([category, total]) => `<div><dt>${category}</dt><dd>${money(total)}</dd></div>`).join('');
  return card('商品清单', 'cart', `<table class="commodity">
    <thead><tr><th scope="col">商品</th><th scope="col">数量</th><th scope="col">单价</th><th scope="col">小计</th></tr></thead>
    <tbody>${rows}</tbody></table>`, 'shopping-list') + card('费用明细', 'receipt', `<dl>${summary}</dl>`, 'summary');
}

function travelDetails() {
  const moments = [
    ['山景温泉', 'plan-covers/hot-spring.webp'],
    ['当地美食', 'plan-covers/trip-preview-congee.webp'],
    ['舒适住宿', 'plan-covers/trip-preview-linen.webp'],
  ];
  const gallery = moments.map(([label, file]) => `<figure>${image(file)}<figcaption>${label}</figcaption></figure>`).join('');
  const route = card('旅行路线', 'map', `<div class="map">
    ${image('approval-themes/terrain-map.webp', '龙门温泉旅行路线的地形示意')}
    <svg class="map-route" viewBox="0 0 260 130" preserveAspectRatio="none" aria-hidden="true">
      <path d="M40 101C65 93 79 62 107 77S140 96 167 61 189 45 220 29" fill="none" stroke="#7727f1" stroke-width="4" stroke-linecap="round"/>
      <g fill="white" stroke="#7727f1" stroke-width="4"><circle cx="40" cy="101" r="5"/><circle cx="220" cy="29" r="5"/></g>
    </svg><span class="map-pin">路线示意</span></div>`);
  return card('这次的小期待', 'star', `<div class="gallery">${gallery}</div>`)
    + `<div class="split">${route}${expenseList(tripExpenses)}</div>`;
}

const candidates = [
  { name: '电影《星河漫游》', media: image('template-platform/space.webp', '', 'candidate-photo'), initialVotes: 1 },
  { name: '脱口秀《周末有梗》', media: '<div class="comedy-stage photo-atlas" aria-hidden="true"></div>', initialVotes: 1 },
];

function entertainmentDetails() {
  const options = candidates.map(({ name, media, initialVotes }, index) => `
    <label class="candidate">
      <input class="choice-radio" type="radio" name="candidate" value="${index}" aria-label="${name}" aria-describedby="candidate-votes-${index}" ${index === 0 ? 'checked' : ''}>
      ${media}
      <span class="candidate-caption">
        <span class="candidate-mark" aria-hidden="true"></span>
        <span class="candidate-name">${name}</span>
        <span class="candidate-votes" id="candidate-votes-${index}">${initialVotes + (index === 0 ? 1 : 0)} 票</span>
      </span>
    </label>`).join('');
  const slots = ['19:30', '21:00'].map((time, index) => `
    <label class="session">
      <input class="choice-radio" type="radio" name="showtime" value="${time}" ${index === 0 ? 'checked' : ''}>
      <span>${time}</span>
    </label>`).join('');
  return card('候选项目', 'film', `
    <fieldset class="choices candidate-choices" aria-label="选择候选项目"><div class="candidates">${options}</div></fieldset>
    <output class="screen-reader-status" role="status" aria-live="polite" id="candidate-status"></output>
    <fieldset class="choices session-choices"><legend>场次</legend><div class="option-grid">${slots}</div></fieldset>`)
    + expenseList(outingExpenses);
}

const sumExpenses = entries => entries.reduce((total, [, value]) => total + value, 0);
const themes = {
  shopping: {
    name: '家庭采购', title: '家庭采购 · 一周生鲜补给', date: '2026-12-12', location: '社区生鲜店',
    hero: 'template-platform/market-cover.webp', heroClass: 'shopping-photo', alt: '厨房暖光下的生鲜食材、牛奶与鸡蛋',
    total: products.reduce((total, { count, price }) => total + count * price, 0), details: shoppingDetails,
  },
  travel: {
    name: '旅行活动', title: '旅行活动 · 龙门温泉周末', date: '2026-12-12', endDate: '2026-12-13', location: '龙门温泉',
    hero: 'approval-themes/autumn-hot-spring.webp', alt: '秋日龙门温泉风景',
    total: sumExpenses(tripExpenses), details: travelDetails,
  },
  entertainment: {
    name: '电影与脱口秀', title: '电影与脱口秀 · 周末娱乐计划', date: '2026-12-12', location: '城市剧场',
    hero: 'template-platform/cinema-cover.webp', heroClass: 'entertainment-photo', alt: '影院座椅、爆米花、场记板与脱口秀麦克风',
    total: sumExpenses(outingExpenses), details: entertainmentDetails,
  },
};

const dialog = document.querySelector('#proposal');
const content = document.querySelector('#proposal-content');
const select = document.querySelector('#theme-select');
const reopen = document.querySelector('#reopen');
const feedback = document.querySelector('#decision');
let current = 'shopping';

const infoEditor = document.querySelector('#info-editor');
const infoForm = document.querySelector('#info-form');
const infoFields = document.querySelector('#info-fields');
const household = [
  { id: 'dad', name: '爸爸', photo: 'dad.jpg' },
  { id: 'mom', name: '妈妈', photo: 'mom.jpg' },
  { id: 'child', name: '小雨' },
];
const themeInfo = Object.fromEntries(Object.entries(themes).map(([key, theme]) => [key, {
  date: theme.date,
  endDate: theme.endDate ?? '',
  location: theme.location,
  address: '',
  members: household.map(person => person.id),
}]));
const dateFormat = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', timeZone: 'UTC' });
let editingField;
let disposeInfo;
const infoActions = infoEditor.querySelector('.info-editor-actions');

function dateLabel(state) {
  if (!state.date) return '选择日期';
  const start = dateFormat.format(new Date(state.date));
  if (!state.endDate || state.endDate === state.date) return start;
  const end = state.date.slice(0, 7) === state.endDate.slice(0, 7)
    ? Number(state.endDate.slice(-2)) + '日'
    : dateFormat.format(new Date(state.endDate));
  return start + '–' + end;
}

function avatar(person) {
  return person.photo ? image(person.photo) : `<span>${person.name.slice(-1)}</span>`;
}

const infoArtwork = {
  users: '<circle cx="20" cy="10" r="4" fill="#e7a5a1"/><path d="M15 22v-3a5 5 0 0 1 10 0v3z" fill="#e7a5a1"/><circle cx="10" cy="10" r="4.5" fill="#8b60d0"/><path d="M3 23v-2a7 7 0 0 1 14 0v2z" fill="#6744ab"/><path d="M7 20a3 3 0 0 1 3-3" fill="none" stroke="#c5a8ef" stroke-width="1.5" stroke-linecap="round"/>',
};

function renderInfo() {
  const meta = content.querySelector('.proposal-meta');
  const state = themeInfo[current];
  const labels = [
    ['date', themes[current].endDate ? '出行日期' : '日期', 'calendar'],
    ['location', '地点', 'map'],
    ['members', '参与人员', 'users'],
  ];
  meta.innerHTML = labels.map(([key, label, glyph]) => `<div class="proposal-info">
    <dt class="info-visually-hidden">${label}</dt>
    <dd><button type="button" class="proposal-info-button" data-edit-info="${key}" aria-label="编辑${label}">
      <span class="proposal-info-icon">${glyph === 'users' ? `<svg aria-hidden="true" viewBox="0 0 28 28">${infoArtwork.users}</svg>` : previewIcon(glyph)}</span>
      <span class="proposal-info-text"><span class="proposal-info-label">${label}</span><span class="proposal-info-value"></span></span>
      <span class="proposal-info-chevron">${icon('chevron')}</span>
    </button></dd>
  </div>`).join('');
  const value = key => meta.querySelector('[data-edit-info="' + key + '"] .proposal-info-value');
  value('date').textContent = dateLabel(state);
  value('location').textContent = state.location;
  if (state.address) {
    const address = document.createElement('small');
    address.className = 'proposal-detail-address';
    address.textContent = state.address;
    value('location').append(address);
  }
  const people = household.filter(person => state.members.includes(person.id));
  value('members').innerHTML = people.length
    ? `<span class="avatars" aria-hidden="true">${people.map(avatar).join('')}</span>${people.length} 人参与`
    : '未选择人员';
}

function editInfo(field) {
  if (!infoEditor.hidden && editingField === field) {
    closeInfo();
    return;
  }
  closeInfo(false);
  const state = themeInfo[current];
  editingField = field;
  const title = document.querySelector('#info-editor-title');
  infoEditor.dataset.field = field;
  infoActions.hidden = field === 'date';
  infoActions.querySelector('[type="submit"]').textContent = field === 'location' ? '确认地点' : '确认选择';
  if (field === 'date') {
    const trip = Boolean(themes[current].endDate);
    title.textContent = trip ? '选择出发和返回日期' : '选择日期';
    infoFields.replaceChildren();
    disposeInfo = mountCalendar(infoFields, {
      start: state.date,
      end: state.endDate,
      single: !trip,
      onSelect: selection => {
        state.date = selection.start;
        state.endDate = trip ? selection.end : '';
        renderInfo();
        closeInfo();
      },
    });
  } else if (field === 'location') {
    title.textContent = '选择地点';
    disposeInfo = mountLocation(infoFields, infoForm, state);
  } else {
    title.innerHTML = `<svg class="info-members-heading-icon" aria-hidden="true" viewBox="0 0 28 28">${infoArtwork.users}</svg>选择参与人员`;
    infoFields.innerHTML = `<div class="info-members-summary"><span>家庭成员</span><output aria-live="polite">已选 ${state.members.length} 人</output></div>`
      + '<fieldset class="info-members"><legend class="info-visually-hidden">家庭成员</legend>'
      + household.map(person => `<label class="info-member">
        <span class="info-person-avatar">${avatar(person)}</span>
        <span>${person.name}</span><input type="checkbox" name="members" value="${person.id}"
          aria-label="${person.name}" ${state.members.includes(person.id) ? 'checked' : ''}>
      </label>`).join('') + '</fieldset>';
  }
  infoEditor.hidden = false;
  syncInfoTriggers();
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
}

infoFields.addEventListener('change', event => {
  if (event.target.name !== 'members') return;
  const count = infoFields.querySelectorAll('input[name="members"]:checked').length;
  infoFields.querySelector('output').textContent = `已选 ${count} 人`;
});

function syncInfoTriggers() {
  content.querySelectorAll('[data-edit-info]').forEach(button => {
    button.setAttribute('aria-controls', infoEditor.id);
    button.setAttribute('aria-expanded', String(!infoEditor.hidden && button.dataset.editInfo === editingField));
  });
}

content.addEventListener('click', event => {
  const button = event.target.closest('[data-edit-info]');
  if (button) editInfo(button.dataset.editInfo);
});
infoForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(infoForm);
  const state = themeInfo[current];
  if (editingField === 'date') return;
  if (editingField === 'location') {
    const input = infoForm.elements.location;
    const name = input.value.trim();
    if (!name) {
      input.value = '';
      input.reportValidity();
      return;
    }
    state.location = name;
    state.address = infoForm.elements.address.value.trim();
  } else {
    state.members = data.getAll('members');
  }
  renderInfo();
  closeInfo();
});
function closeInfo(restoreFocus = true) {
  if (infoEditor.hidden) return;
  infoEditor.hidden = true;
  disposeInfo?.();
  disposeInfo = undefined;
  infoFields.replaceChildren();
  syncInfoTriggers();
  if (restoreFocus) content.querySelector('[data-edit-info="' + editingField + '"]')?.focus({ preventScroll: true });
}
infoEditor.querySelectorAll('[data-cancel-info]').forEach(button => {
  button.addEventListener('click', () => closeInfo());
});
dialog.addEventListener('cancel', event => {
  if (infoEditor.hidden) return;
  event.preventDefault();
  closeInfo();
});
dialog.addEventListener('click', event => {
  if (infoEditor.hidden || infoEditor.contains(event.target) || event.target.closest('[data-edit-info]')) return;
  closeInfo(event.target === dialog || infoEditor.contains(document.activeElement));
});

function openTheme(key) {
  if (!Object.hasOwn(themes, key)) return;
  closeInfo(false);
  current = key;
  dialog.dataset.theme = key;
  const theme = themes[key];
  select.value = key;
  document.querySelector('#proposal-title').textContent = theme.title;
  document.querySelector('#document-name').textContent = theme.name + '模板';
  document.querySelector('#inspector-theme').textContent = theme.name;
  document.querySelector('#amount').textContent = money(theme.total);
  feedback.hidden = true;
  const cover = theme.heroClass
    ? `<div class="hero photo-atlas ${theme.heroClass}" role="img" aria-label="${theme.alt}"></div>`
    : image(theme.hero, theme.alt, 'hero');
  content.innerHTML = `<section class="proposal-intro" aria-label="活动信息">
    ${cover}<dl class="proposal-meta has-location"></dl>
  </section>` + theme.details();
  renderInfo();
  syncInfoTriggers();
  if (!dialog.open) {
    dialog.showModal();
    document.querySelector('#proposal-title').focus();
  }
  content.scrollTop = 0;
  const url = new URL(location.href);
  url.searchParams.set('theme', key);
  history.replaceState(null, '', url);
}

for (const [target, tiles] of Object.entries({
  basic: [['image', '主题封面'], ['image', '图片画廊'], ['receipt', '图文卡片'], ['text', '文本'], ['line', '分割线'], ['tag', '标签']],
  business: [['chart', '图表'], ['receipt', '费用明细'], ['line', '进度条'], ['pie', '统计数据']],
  layouts: [['row', '横向布局'], ['column', '纵向布局'], ['grid', '网格布局']],
})) {
  document.getElementById(target).innerHTML = tiles.map(([glyph, label]) => `<span class="tile">${icon(glyph)}${label}</span>`).join('');
}
document.querySelectorAll('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });
for (const [key, theme] of Object.entries(themes)) {
  select.add(new Option(theme.name, key));
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theme-card';
  button.innerHTML = image(theme.hero) + `<span>${theme.name}</span>`;
  button.addEventListener('click', () => openTheme(key));
  document.querySelector('#theme-grid').append(button);
}
content.addEventListener('change', event => {
  const input = event.target;
  if (input.name !== 'candidate') return;
  const selectedIndex = Number(input.value);
  content.querySelectorAll('.candidate-votes').forEach((node, index) => {
    const votes = candidates[index].initialVotes + (index === selectedIndex ? 1 : 0);
    node.textContent = votes + ' 票';
  });
  content.querySelector('#candidate-status').textContent = '已选择' + candidates[selectedIndex].name;
});
select.addEventListener('change', () => openTheme(select.value));
reopen.addEventListener('click', () => openTheme(current));
document.querySelector('#close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  closeInfo(false);
  reopen.focus();
});
for (const button of document.querySelectorAll('[data-decision]')) {
  button.addEventListener('click', () => {
    feedback.textContent = `测试选择：${button.dataset.decision}`;
    feedback.hidden = false;
  });
}
const initial = new URLSearchParams(location.search).get('theme');
openTheme(Object.hasOwn(themes, initial) ? initial : current);
