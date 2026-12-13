const header = document.querySelector('.header');
const menuButton = document.querySelector('.menu-btn');
const navigation = document.querySelector('#navigation');
const links = Array.from(navigation.querySelectorAll('a'));
const sections = links.map(link => document.querySelector(link.hash));

function displayMenu(expanded) {
  header.classList.toggle('open', expanded);
  menuButton.setAttribute('aria-expanded', String(expanded));
  menuButton.setAttribute('aria-label', translate(expanded ? 'Закрыть меню' : 'Открыть меню'));
}

menuButton.addEventListener('click', event => {
  const expanded = !header.classList.contains('open');
  displayMenu(expanded);
  if (expanded && event.detail === 0) links[0].focus();
});
document.addEventListener('click', event => {
  if (!header.classList.contains('open') || menuButton.contains(event.target)) return;
  if (!navigation.contains(event.target) || event.target.closest('a')) displayMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.classList.contains('open')) {
    displayMenu(false);
    menuButton.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!header.contains(event.target) && header.classList.contains('open')) displayMenu(false);
});
matchMedia('(min-width:1021px)').addEventListener('change', () => displayMenu(false));

let current = -1;
const heroActions = document.querySelector('.hero .actions');
function updateHeader() {
  const height = header.offsetHeight;
  const pastIntro = heroActions.getBoundingClientRect().bottom <= height;
  const position = height + window.innerHeight * 0.24;
  const active = sections.findLastIndex(section => section.getBoundingClientRect().top <= position);
  header.classList.toggle('pinned', window.scrollY > 12);
  header.classList.toggle('after-intro', pastIntro);
  if (current === active) return;
  links[current]?.removeAttribute('aria-current');
  links[active]?.setAttribute('aria-current', 'location');
  current = active;
}
window.addEventListener('scroll', updateHeader, {passive:true});
window.addEventListener('resize', updateHeader);
const headerSize = new ResizeObserver(() => {
  const fixed = getComputedStyle(header).position === 'sticky';
  document.documentElement.style.setProperty('--top-offset', (fixed ? header.offsetHeight : 8) + 'px');
  header.style.setProperty('--toolbar-height', header.querySelector('.toolbar').offsetHeight + 'px');
  updateHeader();
});
headerSize.observe(header);
updateHeader();

// Browsers without view timelines can animate photos as they enter either edge.
if (!CSS.supports('animation-timeline:view()') && 'IntersectionObserver' in window) {
  const motion = matchMedia('(prefers-reduced-motion:no-preference)');
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting || !motion.matches || document.documentElement.classList.contains('reading')) continue;
      const {top, bottom} = entry.boundingClientRect;
      if (top > 0 && bottom < innerHeight) continue;
      const offset = top < 0 ? -16 : 16;
      entry.target.animate([{translate:'0 ' + offset + 'px', opacity:.75}, {translate:'0 0', opacity:1}],
        {duration:360, easing:'ease-out'});
    }
  });
  document.querySelectorAll('.frame,.group,.collage,.portrait,.method-art').forEach(el => observer.observe(el));
}

// Keep the active question visible if the previous answer collapses above it.
document.querySelectorAll('details[name]').forEach(item => {
  item.querySelector('summary').addEventListener('click', () => {
    requestAnimationFrame(() => {
      if (!item.open) return;
      const limit = getComputedStyle(header).position === 'sticky' ? header.offsetHeight : 0;
      const top = item.getBoundingClientRect().top;
      if (top < limit) window.scrollBy({top:top - limit - 12,behavior:'instant'});
    });
  });
});

const agePicker = document.querySelector('.age-picker');
const ageCards = document.querySelectorAll('.group-grid .group');
function showAge(age) {
  for (const button of agePicker.children) {
    button.setAttribute('aria-pressed',String(button.dataset.age === age));
  }
  for (const card of ageCards) card.hidden = age !== 'all' && card.id !== age;
}
agePicker.addEventListener('click', event => {
  const button = event.target.closest('[data-age]');
  if (button) showAge(button.dataset.age);
});
agePicker.hidden = false;
document.querySelector('.facts a[href="#groups"]').addEventListener('click', () => showAge('all'));

const tabs = document.querySelectorAll('.switch button');
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(button => {
      const selected = button === tab;
      button.setAttribute('aria-pressed', String(selected));
      document.getElementById(button.getAttribute('aria-controls')).hidden = !selected;
    });
  });
});

const tour = document.querySelector('#booking');
const form = document.querySelector('#tour-form');
const done = document.querySelector('#complete');
const guest = form.elements.guest;
const phone = form.elements.phone;
const group = form.elements.group;

function clearError(input) {
  input.removeAttribute('aria-invalid');
  document.getElementById(input.id + '-error').textContent = '';
}

function linkedDialog() {
  if (!location.hash) return null;
  const target = document.getElementById(location.hash.slice(1));
  return target instanceof HTMLDialogElement ? target : null;
}

let dialogOrigin = '';
let restoreFrame = 0;
function syncDialog() {
  const dialog = linkedDialog();
  const currentDialog = document.querySelector('dialog[open]');
  if (dialog && currentDialog === dialog) return;
  if (currentDialog === tour) clearTour();
  if (!dialog) {
    // A normal dismissal returns to the trigger. A multi-step Back should
    // instead focus the destination section, even if the dialog was still open.
    if (!currentDialog && !restoreFrame && !document.activeElement.matches('[data-book],[data-open]')) return;
    const hash = location.hash;
    const returning = currentDialog && hash === dialogOrigin;
    currentDialog?.close();
    const section = !returning && sections.find(item => '#' + item.id === hash);
    if (!returning && !section) return;
    const y = scrollY;
    const trigger = document.activeElement;
    cancelAnimationFrame(restoreFrame);
    restoreFrame = requestAnimationFrame(() => {
      restoreFrame = 0;
      if (hash !== location.hash) return;
      if (section) {
        section.tabIndex = -1;
        section.focus({preventScroll:true});
        section.scrollIntoView({behavior:'instant'});
      } else {
        window.scrollTo({top:y, behavior:'instant'});
        trigger.focus({preventScroll:true});
      }
    });
    return;
  }
  currentDialog?.close();
  dialogOrigin = history.state?.origin || '';
  if (dialog === tour) {
    const age = agePicker.querySelector('[aria-pressed=true]').dataset.age;
    group.value = history.state?.book || (age === 'all' ? '' : age);
  }
  displayMenu(false);
  if (dialog.id === 'search') {
    query.value = '';
    findSections();
  }
  if (dialog.id === 'viewer') showPhoto(photoIndex);
  dialog.showModal();
  dialog.scrollTop = 0;
}

function openWindow(dialog, book = '') {
  // Search results replace the search itself in browser history.
  const replacing = !!document.querySelector('dialog[open]');
  const action = replacing ? 'replaceState' : 'pushState';
  history[action]({dialog: dialog.id, book, origin:replacing ? dialogOrigin : location.hash}, '', '#' + dialog.id);
  syncDialog();
}

function dismissWindow(dialog) {
  if (history.state?.dialog === dialog.id) history.back();
  else {
    history.replaceState(null, '', location.href.split('#')[0]);
    syncDialog();
  }
}

document.querySelectorAll('[data-open]').forEach(button => {
  const dialog = document.getElementById(button.dataset.open);
  button.addEventListener('click', () => {
    openWindow(dialog);
    const video = dialog.querySelector('video');
    if (video) {
      for (const track of video.textTracks) {
        track.mode = pageRoot.lang === 'kk' && track.language === 'kk' ? 'showing' : 'disabled';
      }
      // Native controls remain available if playback requires another tap.
      video.play().catch(() => {});
    }
  });
});

document.querySelectorAll('[data-book]').forEach(button => {
  button.addEventListener('click', () => openWindow(tour, button.dataset.book));
});

document.querySelectorAll('dialog').forEach(dialog => {
  const video = dialog.querySelector('video');
  if (video) dialog.addEventListener('close', () => video.pause());
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismissWindow(dialog);
  });
  dialog.querySelectorAll('.dismiss, .dismiss-end').forEach(button => {
    button.addEventListener('click', () => dismissWindow(dialog));
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dismissWindow(dialog);
  });
});

function validate(input, valid, error) {
  clearError(input);
  if (valid) return true;
  input.setAttribute('aria-invalid', 'true');
  document.getElementById(input.id + '-error').textContent = translate(error);
  return false;
}

[guest, phone].forEach(input => input.addEventListener('input', () => clearError(input)));

const draft = document.querySelector('#draft');
const sendTour = document.querySelector('#send-tour');
form.addEventListener('submit', event => {
  event.preventDefault();
  const name = guest.value.trim();
  const nameOK = validate(guest, /^\p{L}[\p{L}\p{M} .’'ʼ-]*$/u.test(name), name ? 'В имени используйте буквы, пробелы, дефис или апостроф.' : 'Укажите ваше имя.');
  const number = phone.value.trim();
  const digits = number.replace(/\D/g, '');
  const formatOK = /^(?:(?:\+?7|8)[ -]?)?(?:\(\d{3}\)|\d{3})[ -]?\d{3}[ -]?\d{2}[ -]?\d{2}$/.test(number);
  const lengthOK = /^([78]\d{10}|\d{10})$/.test(digits) && (!number.startsWith('+') || /^7\d{10}$/.test(digits));
  const repeated = /^(\d)\1{9}$/.test(digits.slice(-10));
  const phoneOK = validate(phone, formatOK && lengthOK && !repeated, 'Введите номер из 10 цифр после +7.');
  if (!nameOK || !phoneOK) {
    (nameOK ? phone : guest).focus();
    return;
  }
  const age = group.value ? group.selectedOptions[0].textContent : '';
  const message = pageRoot.lang === 'kk'
    ? ['Сәлеметсіз бе! Менің атым — ' + name + '. Monte Kids балабақшасына экскурсияға жазылғым келеді.', age && 'Топ: ' + age, 'Телефоным: ' + number, 'Қай уақытта келуге болады?']
    : ['Здравствуйте! Меня зовут ' + name + '. Хочу записаться на экскурсию в Monte Kids.', age && 'Группа: ' + age, 'Мой телефон: ' + number, 'Когда можно прийти?'];
  draft.textContent = message.filter(Boolean).join('\n');
  sendTour.href = 'https://wa.me/77781622075?text=' + encodeURIComponent(draft.textContent);
  form.hidden = true;
  done.hidden = false;
  tour.setAttribute('aria-labelledby', 'complete-title');
  done.querySelector('h2').focus();
});

function resetPreview() {
  draft.textContent = '';
  sendTour.removeAttribute('href');
  form.hidden = false;
  done.hidden = true;
  tour.setAttribute('aria-labelledby', 'booking-title');
  tour.scrollTop = 0;
}
done.querySelector('.edit-tour').addEventListener('click', () => {
  resetPreview();
  guest.focus();
});
function clearTour() {
  form.reset();
  [guest, phone].forEach(clearError);
  resetPreview();
}

const copyButton = document.querySelector('#copy-address');
const destination = document.querySelector('#destination');
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(destination.textContent);
    copyButton.textContent = translate('Адрес скопирован');
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(destination);
    copyButton.textContent = translate('Адрес выделен для копирования');
  }
});
document.querySelector('#route').addEventListener('close', () => {
  copyButton.textContent = translate('Скопировать адрес');
});

// Keep both languages in the offline copy without rebuilding the page on switch.
const pageRoot = document.documentElement;
const dictionary = JSON.parse(document.getElementById('kazakh').textContent);
const normalize = text => text.replace(/\s+/g, ' ').trim();
const translate = text => pageRoot.lang === 'kk' ? dictionary[normalize(text)] ?? text : text;
const languageButtons = document.querySelectorAll('[data-language]');
const readingButton = document.getElementById('reading');
const localized = [];

for (const element of document.querySelectorAll('body *, title, meta[name="description"]')) {
  if (element.closest('script,svg,[data-language],h2 span[lang]')) continue;
  for (const key of ['alt','placeholder','aria-label','content']) {
    const value = element.getAttribute(key);
    if (value && dictionary[value]) localized.push(() => element.setAttribute(key, translate(value)));
  }
  if (element.hasAttribute('data-kk-url')) {
    const url = element.href;
    localized.push(() => { element.href = pageRoot.lang === 'kk' ? element.dataset.kkUrl : url; });
  }
  for (const node of element.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) continue;
    const original = node.nodeValue;
    if (!dictionary[normalize(original)]) continue;
    localized.push(() => {
      node.nodeValue = original.replace(original.trim(), translate(original.trim()));
    });
  }
}

function preference(key, value) {
  try {
    if (value === undefined) return localStorage.getItem('monte.' + key);
    localStorage.setItem('monte.' + key, value);
  } catch { /* Storage can be unavailable when opening a local file. */ }
}
function setReading(active) {
  pageRoot.classList.toggle('reading',active);
  const label = translate(active ? 'Обычная версия' : 'Версия для слабовидящих');
  readingButton.setAttribute('aria-pressed',String(active));
  readingButton.setAttribute('aria-label',label);
  readingButton.querySelector('span').textContent = label;
}
function setLanguage(language) {
  pageRoot.lang = language;
  localized.forEach(apply => apply());
  languageButtons.forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.language === language));
  });
  setReading(pageRoot.classList.contains('reading'));
  copyButton.textContent = translate('Скопировать адрес');
  displayMenu(false);
}
function keepSection(change) {
  const at = sections[current];
  const offset = at && at.getBoundingClientRect().top - header.offsetHeight;
  change();
  if (at) {
    const adjustment = at.getBoundingClientRect().top - header.offsetHeight - offset;
    window.scrollBy({top:adjustment,behavior:'instant'});
  }
  updateHeader();
}
setLanguage(preference('language') === 'kk' ? 'kk' : 'ru');
setReading(preference('reading') === 'true');
languageButtons.forEach(button => button.addEventListener('click', () => {
  keepSection(() => setLanguage(button.dataset.language));
  preference('language',pageRoot.lang);
}));
readingButton.addEventListener('click', () => {
  const active = !pageRoot.classList.contains('reading');
  keepSection(() => setReading(active));
  preference('reading',String(active));
});

// Rebuild the local index when the dialog opens, using the current language.
const searchWindow = document.getElementById('search');
const query = document.getElementById('query');
const matches = document.getElementById('matches');
const statusLine = document.getElementById('search-status');
let searchIndex = [];

const sectionTerms = {
  booking: 'как записаться попасть на экскурсию просмотр визит экскурсия запись заявка оставить заявку экскурсияға жазылу өтінім',
  about: 'о нас детский сад біз туралы балабақша',
  groups: 'адаптация привыкание привыкнуть бейімделу беймделу возраст группа группы с какого возраста со скольки лет берут принимают детей топтар жас неше жастан қабылдайсыздар',
  life: 'режим дня распорядок расписание күн тәртібі кесте',
  gallery: 'галерея фото фотографии фотогалерея видео видеоэкскурсия бейне кітапхана библиотека пицца суреттер фотосуреттер переливаем воду цилиндры огурец қияр цилиндрлерді',
  contacts: 'цена стоимость оплата сколько стоит места поступление прием зачисление бағасы ақы бос орын выходной суббота воскресенье сенбі жексенбі телефон номер телефона позвонить контакты адрес Уральск где вы находитесь находится часы график работы связь байланыс телефон нөмірі Орал мекенжай мекенжайы мекен жай қайда орналасқан жұмыс уақыты whatsapp ватсап вацап instagram инстаграм отзывы пікірлер',
  route: 'как вас найти добраться доехать маршрут карта 2гис 2gis яндекс карталар қалай жетуге болады бағыт жол',
  official: 'документы сведения реквизиты бин реестр құжаттар мәліметтер бсн тізілім',
  teachers: 'педагоги воспитатели команда педагогтер тәрбиешілер ұжым',
  method: 'метод методика монтессори montessori әдіс әдісі әдістеме әдістемесі',
  values: 'ценности құндылықтар',
  childhood: ''
};
// Terms for the individual answers in page order.
const answerTerms = {
  life: [
    'завтрак утро таңғы ас', '', '', 'прогулка улица спорт танцы хореография серуен би',
    'занятия языками изучение английский английского казахский казахского язык языки музыка қазақ ағылшын тілі тіл тілдер үйрету үйрену', '', '', '', '',
    'еда обед ужин питание детей меню сколько раз в день кормят чем 4 разовое четырехразовое сон спят тихий час дневной отдых тамақ тамақтану түскі ас мәзірі күніне неше 4 рет береді күндізгі ұйқы ұйықтай демалыс'
  ],
  activities: ['', 'сенсорика текстуре бетінің', 'математика счет сандар', 'речь чтение письмо сөйлеу оқу жазу'],
};

// Accept searches from a Russian keyboard, while displaying the original spelling.
const foldedLetters = {'ё':'е','і':'и','қ':'к','ғ':'г','ұ':'у','ү':'у','ө':'о','ә':'а','ң':'н'};
function searchWords(text) {
  return text.toLowerCase().replace(/[ёіқғұүөәң]/g, letter => foldedLetters[letter])
    .replace(/\p{L}+/gu, w => /[а-я]/.test(w) ? w.replaceAll('i','и').replaceAll('c','с') : w)
    .replace(/(\d)\.(?=\d)/g,'$1,')
    .match(/\d+(?:,\d+)?|\p{L}+/gu) || [];
}

// Match a child's age, leaving age ranges, addresses and meal counts to text search.
function groupsForAge(words) {
  words = words.map(w => w === 'полтора' ? '1,5' : w);
  const numbers = words.filter(w => /^\d/.test(w));
  if (!numbers.length || !words.every(w => /^(\d|ребен|год|лет|мес|бала|жас|ай|групп|топ|выбр|подойд|танда)/u.test(w))) return null;
  const months = words.some(w => w.startsWith('мес') || w.startsWith('ай'));
  if (numbers.length > 1 && !(numbers.length === 2 && months)) return null;
  const first = Number(numbers[0].replace(',','.'));
  const age = numbers.length === 2 ? first + Number(numbers[1])/12 : months ? first / 12 : first;
  if (age < 1.5 || age > 6) return null;
  if (age === 3) return searchIndex.filter(item => item.node.id === 'groups');
  return searchIndex.filter(({node}) =>
    (age < 3 && node.matches('.young details')) ||
    (age > 3 && node.matches('.older details')));
}

function indexSections() {
  const entries = [];
  for (const [id, terms] of Object.entries(sectionTerms)) {
    const target = document.getElementById(id);
    if (!target) continue;
    const title = target.querySelector('h2 [lang="' + pageRoot.lang + '"]') || target.querySelector('h2');
    const label = normalize((links[sections.indexOf(target)] || title).textContent);
    function add(node, name, keywords, panel, prefix = '') {
      const copy = node.cloneNode(true);
      copy.querySelectorAll('details, .day, .group, button, select, #complete, [lang]:not([lang="' + pageRoot.lang + '"])')
        .forEach(part => part.remove());
      copy.querySelectorAll('br').forEach(br => br.replaceWith(' '));
      const primary = searchWords(name + ' ' + keywords);
      const intro = node === target && id === 'groups' ? document.querySelector('.facts strong')?.textContent :
        node.closest('.group')?.querySelector('.group-info p')?.textContent;
      const full = primary.concat(searchWords([prefix, intro, copy.textContent].join(' ')));
      entries.push({target, node, name:prefix + name, panel, primary, full});
    }
    add(target, label, terms);
    if (id === 'method') {
      for (const tab of tabs) add(tab, normalize(tab.textContent), '', tab.getAttribute('aria-controls'));
    }
    target.querySelectorAll('details, .day li, #meals').forEach((detail, index) => {
      const card = detail.closest('.group');
      if (card) {
        const age = card.querySelector('.group-pic span').textContent;
        const groupName = card.querySelector('h3').textContent;
        const ages = card.matches('.young') ? '1,5 2 3 года жас ясли кіші младшая группа топ' :
          '3 4 5 6 года лет жас старшая группа ересек топ подготовка к школе мектепке дайындық';
        add(detail, groupName + ' · ' + age, ages);
        return;
      }
      const panel = detail.closest('.explore .folds');
      const position = panel ? Array.from(panel.querySelectorAll('details')).indexOf(detail) : index;
      const aliases = answerTerms[panel?.id || id]?.[position] || '';
      if (detail.matches('.day li') && !aliases) return;
      add(detail, (detail.querySelector('summary,h3') || detail).textContent, aliases, panel?.id, label + ' · ');
    });
  }
  return entries;
}

function visitResult({target, node, panel}) {
  if (target.id === 'groups') showAge(node.closest('.group')?.id || 'all');
  if (panel) document.querySelector('.switch [aria-controls="' + panel + '"]').click();
  const detail = node.matches('details');
  if (detail) node.open = true;
  if (target.tagName === 'DIALOG') {
    openWindow(target);
    if (!detail) return;
  } else {
    searchWindow.close();
    history.replaceState(null, '', '#' + target.id);
  }
  const focus = detail ? node.querySelector('summary') : node;
  if (focus === target || focus.matches('.day li, #meals')) focus.tabIndex = -1;
  focus.focus({preventScroll:true});
  focus.scrollIntoView({block:focus === target ? 'start' : 'center'});
}

// Question words add little to a short site search. Keep the original query
// for exact heading matches and use the main words as a fallback.
const fillerWords = new Set(searchWords('вы ваш ваше ваши у вас что такое когда чем где кто как какая какую какой какие куда сколько в для на с к ли есть после сад садик сада саду дети ребёнку болады қалай қандай балалар ма ме'));
function similarWord(word, token) {
  if (word === token) return true;
  if (Math.min(word.length, token.length) < 4) return false;
  const simple = s => s.replace(/(.)\1+/gu, '$1');
  if (simple(word) === simple(token)) return true;
  // Allow endings such as «обеда» and «тілдерді».
  const root = token.slice(0, Math.max(4, token.length - 2));
  return word.startsWith(root);
}

function findSections() {
  if (!query.value) searchIndex = indexSections();
  const words = searchWords(query.value);
  const keywords = words.filter(word => !fillerWords.has(word));
  const found = list => words.every(word => list.some(token => token === word ||
    (word.length >= 3 && token.startsWith(word))));
  // Prefer headings and synonyms, then fall back to text in closed answers.
  let results = groupsForAge(keywords) ?? searchIndex.filter(item => words.length ? found(item.primary) : item.node === item.target);
  if (words.length === 1 && results.length > 1) {
    results.sort((a,b) => Number(b.primary.includes(words[0])) - Number(a.primary.includes(words[0])));
  }
  if (!results.length && keywords.length) {
    results = searchIndex.filter(item => keywords.every(word => item.primary.some(token => similarWord(word,token))));
  }
  if (!results.length) results = searchIndex.filter(item => found(item.full));
  matches.replaceChildren();
  for (const item of results) {
    const result = document.createElement('button');
    result.textContent = item.name;
    result.addEventListener('click', () => visitResult(item));
    matches.append(result);
  }
  statusLine.textContent = !results.length ? translate('Ничего не найдено. Попробуйте другое слово.') :
    words.length ? translate('Результаты поиска') + ' · ' + results.length : translate('Разделы сайта');
}
query.addEventListener('input', findSections);
query.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing) {
    event.preventDefault();
    matches.firstElementChild?.click();
  }
});

const album = document.querySelector('.album-strip');
const viewer = document.getElementById('viewer');
const photos = Array.from(album.children);
let photoIndex = 0;
function showPhoto(index) {
  photoIndex = (index + photos.length) % photos.length;
  const card = photos[photoIndex];
  const image = card.querySelector('img').cloneNode();
  image.loading = 'eager';
  viewer.querySelector('.album-image').replaceChildren(image);
  viewer.querySelector('p').textContent = (photoIndex + 1) + ' / ' + photos.length;
}
photos.forEach((card, index) => card.addEventListener('click', () => {
  photoIndex = index;
  openWindow(viewer);
}));
viewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') showPhoto(photoIndex - 1);
  if (event.key === 'ArrowRight') showPhoto(photoIndex + 1);
});
const photoSurface = viewer.querySelector('.album-image');
let swipeStart;
photoSurface.addEventListener('pointerdown', event => {
  swipeStart = event.pointerType === 'touch' && event.isPrimary ? event : null;
});
photoSurface.addEventListener('pointercancel', () => { swipeStart = null; });
photoSurface.addEventListener('pointerup', event => {
  if (swipeStart?.pointerId !== event.pointerId) return;
  const dx = event.clientX - swipeStart.clientX;
  const dy = event.clientY - swipeStart.clientY;
  swipeStart = null;
  if (Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.5)) showPhoto(photoIndex - Math.sign(dx));
});
document.querySelectorAll('.album-nav').forEach(nav => {
  Array.from(nav.children).forEach((button, index) => button.addEventListener('click', () => {
    const step = index ? 1 : -1;
    if (viewer.open) return showPhoto(photoIndex + step);
    const end = album.scrollWidth - album.clientWidth;
    const stride = photos[1].offsetLeft - photos[0].offsetLeft;
    const next = album.scrollLeft + step * stride;
    album.scrollLeft = step > 0 && album.scrollLeft >= end - 1 ? 0 :
      step < 0 && album.scrollLeft <= 1 ? end : next;
  }));
});

// A direct link such as #official should also close to the page with Back.
window.addEventListener('popstate', syncDialog);
const initialDialog = linkedDialog();
if (initialDialog && history.state?.dialog !== initialDialog.id) {
  history.replaceState(null, '', location.href.split('#')[0]);
  openWindow(initialDialog);
} else {
  syncDialog();
}
