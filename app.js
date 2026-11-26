'use strict';

const products = {
  herbs: { name: 'Ведёрко с дикими травами', price: 1500, image: 'wild-herbs' },
  succulent: { name: 'Суккулент в керамическом кашпо', price: 1000, image: 'succulent' },
  lavender: { name: 'Ведёрко с лавандой', price: 1500, image: 'lavender' }
};
const similarTopic = 'Композиция, похожая на «Белое облако»';
const storageKey = 'roses-are-red.demo-order.v1';
const money = new Intl.NumberFormat('ru-RU');
const moscowClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Moscow', dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23'
});
const steps = { cart: 'Состав', fulfilment: 'Получение', contact: 'Контакты', review: 'Проверка' };
const titles = {
  cart: 'Состав заявки', fulfilment: 'Получение заказа', contact: 'Контактные данные',
  review: 'Проверьте заявку', roses: 'Букет роз на заказ', similar: 'Запрос композиции',
  result: 'Демо-заявка', cancel: 'Отмена демо-заявки'
};

const order = document.querySelector('#order');
const orderTitle = document.querySelector('#order-title');
const content = document.querySelector('#order-content');
const gallery = document.querySelector('#gallery');
const orderTrigger = document.querySelector('[data-open-order]');
const countBadge = document.querySelector('#cart-count');
const announcement = document.querySelector('#announcement');

function emptyDraft() {
  return {
    items: {}, roses: null, similar: null, method: 'pickup', date: '', time: '',
    address: '', name: '', phone: '', comment: ''
  };
}

function readSaved() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    return value?.number && value.draft && ['saved', 'cancelled'].includes(value.status) ? value : null;
  } catch {
    return null;
  }
}

let saved = readSaved();
let draft = emptyDraft();
let editing = false;
let step = 'cart';
let reviewReturn = false;
let orderOpener = null;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function price(amount) {
  return money.format(amount) + ' ₽';
}

function cartRows(data) {
  const rows = Object.entries(products).filter(([id]) => data.items[id] > 0)
    .map(([id, product]) => ({ ...product, id, quantity: data.items[id] }));
  if (data.roses) {
    const { quantity, shade, budget } = data.roses;
    rows.push({
      id: 'roses', name: 'Букет роз на заказ',
      detail: quantity + ' шт. · ' + shade + ' · бюджет ' + price(Number(budget))
    });
  }
  if (data.similar) rows.push({ id: 'similar', name: data.similar.topic, detail: data.similar.note });
  return rows;
}

function total(data) {
  const rows = cartRows(data);
  if (!rows.length) return '';
  const known = rows.reduce((sum, item) => sum + (item.price ?? 0) * (item.quantity ?? 0), 0);
  const pending = data.roses || data.similar;
  const amount = pending
    ? (known ? 'Сумма известных цен: ' + price(known) : 'Стоимость по запросу')
    : 'Итого: ' + price(known);
  return '<div class="total"><p><strong>' + amount + '</strong></p>' +
    (data.roses && known ? '<p>Стоимость букета уточнит студия</p>' : '') +
    (data.similar && known ? '<p>Стоимость композиции уточнит студия</p>' : '') + '</div>';
}

function updateBadge() {
  const savedView = saved && !editing;
  const count = cartRows(savedView ? saved.draft : draft)
    .reduce((sum, row) => sum + (row.quantity ?? 1), 0);
  countBadge.hidden = count === 0 || (savedView && saved.status === 'cancelled');
  countBadge.textContent = count;
  orderTrigger.querySelector('[data-order-label]').textContent = savedView ? 'Моя заявка' : 'Заявка';
  const countLabel = countBadge.hidden ? '' : ', позиций: ' + count;
  orderTrigger.setAttribute('aria-label', (savedView ? 'Открыть демо-заявку' : 'Открыть заявку') + countLabel);
}

function startChanges() {
  if (saved && !editing) {
    draft = saved.status === 'saved' ? structuredClone(saved.draft) : emptyDraft();
    editing = true;
    reviewReturn = false;
  }
}

function openOrder(next, opener) {
  if (!order.open) orderOpener = opener;
  show(next);
  if (!order.open) order.showModal();
  orderTitle.focus();
}

function show(next, focus = true) {
  step = next;
  updateBadge();
  orderTitle.textContent = titles[step];
  const render = {
    cart: renderCart, fulfilment: renderFulfilment, contact: renderContact,
    review: renderReview, roses: renderRoses, similar: renderSimilar,
    result: renderResult, cancel: renderCancel
  };
  content.innerHTML = render[step]();
  if (focus && order.open) {
    order.scrollTop = 0;
    orderTitle.focus();
  }
}

function progress() {
  return '<ol class="steps" aria-label="Шаги оформления">' +
    Object.entries(steps).map(([key, name], index) =>
      '<li' + (key === step ? ' aria-current="step"' : '') + '>' + (index + 1) + '. ' + name + '</li>'
    ).join('') + '</ol>';
}

function button(text, action, kind = 'outline', attributes = '') {
  return '<button type="button" class="button ' + kind + '" data-action="' + action + '" ' + attributes + '>' + text + '</button>';
}

function submit(text) {
  return '<button class="button primary" type="submit">' + text + '</button>';
}

function field(name, label, value, attributes = '', hint = '', multiline = false) {
  const id = 'field-' + name;
  const hintId = id + '-hint';
  const errorId = id + '-error';
  const common = 'id="' + id + '" name="' + name + '" aria-describedby="' + errorId +
    (hint ? ' ' + hintId : '') + '" ' + attributes;
  const control = multiline
    ? '<textarea ' + common + '>' + escapeHtml(value) + '</textarea>'
    : '<input ' + common + ' value="' + escapeHtml(value) + '">';
  return '<div class="field"><label for="' + id + '">' + label + '</label>' + control +
    (hint ? '<p class="field-hint" id="' + hintId + '">' + hint + '</p>' : '') +
    '<p class="field-error" id="' + errorId + '" hidden></p></div>';
}

function renderCart() {
  const rows = cartRows(draft);
  const savedLink = saved && editing ? button('Вернуться к сохранённой заявке', 'discard-edit') : '';
  if (!rows.length) return progress() + '<p>Выберите композицию или добавьте запрос на букет.</p>' +
    '<div class="form-actions">' + button('Открыть каталог', 'catalog', 'primary') + savedLink + '</div>';
  return progress() + '<ul class="cart-items">' + rows.map(item => {
    const id = item.id;
    const name = escapeHtml(item.name);
    const image = item.image
      ? '<img class="item-image" src="assets/' + item.image + '.webp" alt="">' : '';
    const quantity = item.quantity
      ? '<div class="quantity"><button type="button" data-action="less" data-id="' + id +
        '" aria-label="Уменьшить количество: ' + name + '"' + (item.quantity === 1 ? ' disabled' : '') +
        '>−</button><span aria-label="Количество">' + item.quantity + '</span>' +
        '<button type="button" data-action="more" data-id="' + id + '" aria-label="Увеличить количество: ' +
        name + '">+</button></div>'
      : '<button type="button" class="quiet" data-action="' + id + '">Изменить</button>';
    return '<li class="cart-item"><div class="item-name">' + image + '<div><h3>' + name + '</h3><p>' +
      (item.quantity ? price(item.price * item.quantity) : 'По запросу') +
      '</p>' + (item.detail ? '<p>' + escapeHtml(item.detail) + '</p>' : '') +
      '</div></div><div class="cart-actions">' + quantity +
      '<button type="button" class="quiet" data-action="remove" data-id="' + id + '" aria-label="Удалить: ' +
      name + '">Удалить</button></div></li>';
  }).join('') + '</ul>' + total(draft) + '<div class="form-actions">' +
    button(reviewReturn ? 'К проверке' : 'К получению', reviewReturn ? 'return-review' : 'fulfilment', 'primary') +
    button('Продолжить выбор', 'catalog') + savedLink + '</div>';
}

function renderRoses() {
  const rose = draft.roses ?? {};
  return '<p class="result-status">Стоимость по запросу</p><form novalidate><div class="fields">' +
    field('quantity', 'Количество роз', rose.quantity, 'type="number" min="1" step="1" inputmode="numeric" required') +
    field('shade', 'Желаемый оттенок', rose.shade, 'type="text" maxlength="100" required') +
    field('budget', 'Бюджет, ₽', rose.budget, 'type="number" min="1" step="1" inputmode="numeric" required') +
    '</div><div class="form-actions">' + submit(draft.roses ? 'Сохранить параметры' : 'Добавить в заявку') +
    button('Назад', 'back-from-custom') + '</div></form>';
}

function renderSimilar() {
  return '<p class="result-status">Стоимость по запросу</p><form novalidate><div class="fields">' +
    field('topic', 'Тема запроса', draft.similar?.topic ?? similarTopic, 'type="text" maxlength="150" required') +
    field('note', 'Пожелания (необязательно)', draft.similar?.note, 'maxlength="500"', '', true) +
    '</div><div class="form-actions">' + submit(draft.similar ? 'Сохранить запрос' : 'Добавить в заявку') +
    button('Назад', 'back-from-custom') + '</div></form>';
}

function nowMoscow() {
  const [date, time] = moscowClock.format(new Date()).split(' ');
  return { date, time };
}

function minimumTime() {
  const now = nowMoscow();
  return draft.date === now.date ? now.time : '';
}

function renderFulfilment() {
  const pickup = draft.method === 'pickup';
  return progress() + '<form novalidate><div class="fields">' +
    '<fieldset><legend>Способ получения</legend><div class="options">' +
    '<label><input type="radio" name="method" value="pickup"' + (pickup ? ' checked' : '') + '>Самовывоз</label>' +
    '<label><input type="radio" name="method" value="delivery"' + (!pickup ? ' checked' : '') + '>Доставка</label>' +
    '</div></fieldset>' +
    (pickup ? '<p>Москва, метро «Войковская»</p>' :
      field('address', 'Адрес доставки', draft.address, 'type="text" autocomplete="street-address" maxlength="250" required') +
      '<p class="field-hint">Стоимость доставки уточняется отдельно.</p>') +
    '<div class="field-pair">' + field('date', 'Желаемая дата', draft.date,
      'type="date" min="' + nowMoscow().date + '" required') +
    (pickup ? field('time', 'Желаемое время (МСК)', draft.time,
      'type="time" min="' + minimumTime() + '" required') : '') +
    '</div><p class="field-hint">' + (pickup ? 'Выбранное время требует подтверждения студии.' :
      'Выбранная дата требует подтверждения студии.') + '</p></div><div class="form-actions">' +
    submit(reviewReturn ? 'К проверке' : 'К контактам') + button('Назад', reviewReturn ? 'return-review' : 'cart') +
    '</div></form>';
}

function renderContact() {
  return progress() + '<form novalidate><div class="fields">' +
    field('name', 'Имя', draft.name, 'type="text" autocomplete="name" maxlength="120" required') +
    field('phone', 'Телефон', draft.phone,
      'type="tel" inputmode="tel" autocomplete="tel" maxlength="30" required', 'Например, +7 (900) 000-00-00 или 8 900 000-00-00.') +
    field('comment', 'Комментарий (необязательно)', draft.comment, 'maxlength="750"', '', true) +
    '</div><div class="form-actions">' + submit('К проверке') +
    button('Назад', reviewReturn ? 'return-review' : 'fulfilment') + '</div></form>';
}

function displayDate(value) {
  return value.split('-').reverse().join('.');
}

function summary(data) {
  const rows = cartRows(data);
  const values = [
    ['Получение', data.method === 'pickup' ? 'Самовывоз · Москва, метро «Войковская»' : 'Доставка · ' + data.address],
    ['Желаемая дата', displayDate(data.date)],
    ...(data.method === 'pickup' ? [['Желаемое время', data.time + ' МСК']] : []),
    ['Имя', data.name], ['Телефон', data.phone],
    ...(data.comment.trim() ? [['Комментарий', data.comment]] : [])
  ];
  return '<ul class="summary-items" aria-label="Состав заявки">' + rows.map(item =>
    '<li><span>' + escapeHtml(item.name) + (item.quantity ? ' × ' + item.quantity : '') +
    (item.detail ? '<br><small>' + escapeHtml(item.detail) + '</small>' : '') +
    '</span><span>' + (item.quantity ? price(item.price * item.quantity) : 'По запросу') + '</span></li>'
  ).join('') + '</ul>' + total(data) +
    '<dl class="summary">' + values.map(([label, value]) =>
      '<dt>' + label + '</dt><dd>' + escapeHtml(value) + '</dd>'
    ).join('') + '</dl><p class="field-hint">' +
    (data.method === 'pickup' ? 'Выбранное время требует подтверждения студии.' :
      'Стоимость доставки уточняется отдельно. Выбранная дата требует подтверждения студии.') + '</p>';
}

function renderReview() {
  return progress() + summary(draft) + '<div class="form-actions">' +
    button('Изменить состав', 'edit-cart') + button('Изменить получение', 'edit-fulfilment') +
    button('Изменить контакты', 'edit-contact') + '</div>' +
    '<p class="demo-note">Демо-режим. Заявка сохранится на этом устройстве</p>' +
    '<div class="form-actions">' + button('Сохранить демо-заявку', 'save', 'primary') +
    '</div><p class="form-error" role="alert"></p>';
}

function renderResult() {
  const cancelled = saved.status === 'cancelled';
  return '<p class="result-status">№ ' + escapeHtml(saved.number) + ' · ' +
    (cancelled ? 'Отменена' : 'Сохранена на этом устройстве') + '</p>' + summary(saved.draft) +
    '<div class="form-actions">' + (cancelled ? button('Создать заявку', 'new', 'primary') :
      button('Изменить', 'edit', 'primary') + button('Отменить демо-заявку', 'cancel')) +
    '<a class="button outline" href="tel:+79299006008">Позвонить в студию</a></div>';
}

function renderCancel() {
  return '<p>Отменить демо-заявку № ' + escapeHtml(saved.number) + '?</p>' +
    '<div class="form-actions">' + button('Подтвердить отмену', 'confirm-cancel', 'primary') +
    button('Вернуться к заявке', 'result') + '</div><p class="form-error" role="alert"></p>';
}

function showFieldError(name, message) {
  const input = content.querySelector('[name="' + name + '"]');
  const output = content.querySelector('#field-' + name + '-error');
  if (!input || !output) return;
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
  output.textContent = message;
  output.hidden = !message;
}

function validateFields(errors) {
  Object.entries(errors).forEach(([fieldName, message]) => showFieldError(fieldName, message));
  const invalid = content.querySelector('[aria-invalid="true"]');
  if (invalid) invalid.focus();
  return !invalid;
}

function fulfilmentErrors(data) {
  const now = nowMoscow();
  const date = !data.date ? 'Выберите желаемую дату.' :
    data.date < now.date ? 'Выберите сегодняшнюю или будущую дату.' : '';
  const time = data.method === 'pickup' ? (!data.time ? 'Выберите желаемое время.' :
    data.date === now.date && data.time < now.time ? 'Выберите время, которое ещё не прошло.' : '') : '';
  const address = data.method === 'delivery' && !data.address.trim() ? 'Укажите адрес доставки.' : '';
  return { date, time, address };
}

function contactErrors(data) {
  return {
    name: data.name.trim() ? '' : 'Укажите имя.',
    phone: normalizedPhone(data.phone) ? '' : 'Введите российский номер из 11 цифр с +7 или 8.'
  };
}

function normalizedPhone(value) {
  const compact = value.replace(/[\s()-]/g, '');
  if (!/^(?:\+7|8)\d{10}$/.test(compact)) return '';
  const digits = compact.slice(-10);
  return '+7 (' + digits.slice(0, 3) + ') ' + digits.slice(3, 6) + '-' +
    digits.slice(6, 8) + '-' + digits.slice(8);
}

function persist(record) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(record));
    saved = record;
    return true;
  } catch {
    content.querySelector('.form-error').textContent =
      'Браузер не смог сохранить заявку. Проверьте настройки хранения данных и повторите попытку.';
    return false;
  }
}

function saveOrder() {
  if (step !== 'review' || !cartRows(draft).length) return;
  const errors = fulfilmentErrors(draft);
  if (Object.values(errors).some(Boolean)) {
    reviewReturn = true;
    show('fulfilment');
    validateFields(errors);
    return;
  }
  const invalidContacts = contactErrors(draft);
  if (Object.values(invalidContacts).some(Boolean)) {
    reviewReturn = true;
    show('contact');
    validateFields(invalidContacts);
    return;
  }
  draft.name = draft.name.trim();
  draft.phone = normalizedPhone(draft.phone);
  const number = saved?.status === 'saved' ? saved.number :
    'RR-' + nowMoscow().date.replaceAll('-', '') + '-' +
    Array.from(crypto.getRandomValues(new Uint8Array(3)), byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
  if (persist({ number, status: 'saved', draft: structuredClone(draft) })) {
    editing = false;
    reviewReturn = false;
    show('result');
  }
}

function announce(message) {
  announcement.textContent = message;
}

let customBack = 'catalog';
document.querySelectorAll('[data-add]').forEach(trigger => trigger.addEventListener('click', () => {
  startChanges();
  const id = trigger.dataset.add;
  draft.items[id] = (draft.items[id] ?? 0) + 1;
  reviewReturn = false;
  openOrder('cart', trigger);
  announce('Добавлено в заявку: ' + products[id].name);
}));

document.querySelectorAll('[data-custom], [data-similar]').forEach(trigger => trigger.addEventListener('click', () => {
  startChanges();
  const isSimilar = trigger.hasAttribute('data-similar');
  customBack = isSimilar ? 'works' : 'catalog';
  reviewReturn = false;
  openOrder(isSimilar ? 'similar' : 'roses', trigger);
}));

orderTrigger.addEventListener('click', () => openOrder(saved && !editing ? 'result' : step, orderTrigger));
order.addEventListener('close', () => {
  if (step === 'cancel') step = 'result';
  orderOpener?.focus({ preventScroll: true });
});

function goToSection(id) {
  order.close();
  const heading = document.querySelector('#' + id + '-title');
  heading.tabIndex = -1;
  requestAnimationFrame(() => {
    heading.focus({ preventScroll: true });
    document.getElementById(id).scrollIntoView();
  });
}

function returnFromCustom() {
  if (customBack === 'cart') show('cart');
  else {
    step = 'cart';
    goToSection(customBack);
  }
}

content.addEventListener('click', event => {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const { action, id } = target.dataset;
  switch (action) {
    case 'more':
    case 'less': {
      draft.items[id] += action === 'more' ? 1 : -1;
      show('cart', false);
      const replacement = content.querySelector('[data-action="' + action + '"][data-id="' + id + '"]');
      (replacement.disabled ? content.querySelector('[data-action="more"][data-id="' + id + '"]') : replacement).focus();
      announce('Количество: ' + draft.items[id]);
      break;
    }
    case 'remove':
      if (id in products) delete draft.items[id];
      else draft[id] = null;
      show('cart');
      announce('Позиция удалена');
      break;
    case 'catalog':
      goToSection('catalog');
      break;
    case 'roses':
    case 'similar':
      customBack = 'cart';
      show(action);
      break;
    case 'back-from-custom':
      returnFromCustom();
      break;
    case 'edit-cart':
    case 'edit-fulfilment':
    case 'edit-contact':
      reviewReturn = true;
      show(action.slice(5));
      break;
    case 'return-review':
      if (cartRows(draft).length) {
        reviewReturn = false;
        show('review');
      }
      break;
    case 'edit':
    case 'new':
      startChanges();
      show('cart');
      break;
    case 'discard-edit':
      editing = false;
      reviewReturn = false;
      show('result');
      break;
    case 'save':
      saveOrder();
      break;
    case 'confirm-cancel':
      if (persist({ ...saved, status: 'cancelled' })) show('result');
      break;
    default:
      show(action);
  }
});

content.addEventListener('input', event => {
  const { name, value } = event.target;
  if (!name) return;
  if (['date', 'time', 'address', 'name', 'phone', 'comment'].includes(name)) draft[name] = value;
  showFieldError(name, '');
  if (name === 'date') {
    const time = content.querySelector('[name="time"]');
    if (time) time.min = minimumTime();
  }
});

content.addEventListener('change', event => {
  if (event.target.name === 'method') {
    draft.method = event.target.value;
    show('fulfilment', false);
    content.querySelector('[name="method"]:checked').focus();
  }
});

content.addEventListener('submit', event => {
  event.preventDefault();
  const fields = Object.fromEntries(new FormData(event.target));
  if (step === 'fulfilment') {
    Object.assign(draft, fields);
    if (!validateFields(fulfilmentErrors(draft))) return;
    if (reviewReturn) {
      reviewReturn = false;
      show('review');
    } else show('contact');
    return;
  }
  if (step === 'contact') {
    Object.assign(draft, fields);
    if (!validateFields(contactErrors(draft))) return;
    draft.name = draft.name.trim();
    draft.phone = normalizedPhone(draft.phone);
    reviewReturn = false;
    show('review');
    return;
  }
  if (step === 'roses') {
    const quantity = Number(fields.quantity);
    const budget = Number(fields.budget);
    const shade = fields.shade.trim();
    if (!validateFields({
      quantity: Number.isSafeInteger(quantity) && quantity >= 1 ? '' : 'Укажите целое количество роз больше нуля.',
      shade: shade ? '' : 'Укажите желаемый оттенок.',
      budget: Number.isSafeInteger(budget) && budget >= 1 ? '' : 'Укажите бюджет в рублях больше нуля.'
    })) return;
    draft.roses = { quantity, shade, budget };
    show('cart');
    return;
  }
  if (step === 'similar') {
    const topic = fields.topic.trim();
    if (!validateFields({ topic: topic ? '' : 'Укажите тему запроса.' })) return;
    draft.similar = { topic, note: fields.note.trim() };
    show('cart');
  }
});

document.querySelectorAll('dialog [data-close]').forEach(buttonElement =>
  buttonElement.addEventListener('click', () => buttonElement.closest('dialog').close()));
document.querySelector('#show-gallery').addEventListener('click', () => gallery.showModal());

document.querySelector('#copy-profile').addEventListener('click', async () => {
  const profile = '@lavanderkrolik';
  const status = document.querySelector('#copy-status');
  try {
    await navigator.clipboard.writeText(profile);
    status.textContent = 'Имя профиля скопировано.';
  } catch {
    const input = document.createElement('textarea');
    input.value = profile;
    input.className = 'visually-hidden';
    document.body.append(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    document.querySelector('#copy-profile').focus();
    status.textContent = copied ? 'Имя профиля скопировано.' : 'Имя профиля для копирования: ' + profile;
  }
});

updateBadge();

