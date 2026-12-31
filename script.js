// Leaves: one section open at a time, addressed by the URL hash.
// A hash can also name something inside a section, like #work/pulse
const leaves = [...document.querySelectorAll('.leaf')];
const spines = [...document.querySelectorAll('.spines a')];
const themeColor = document.querySelector('meta[name="theme-color"]');
const activeIndex = () => leaves.findIndex((leaf) => leaf.classList.contains('is-active'));

function open(hash, { push = false, focus = false } = {}) {
  const [id, item] = hash.split('/');
  const active = Math.max(leaves.findIndex((leaf) => leaf.id === id), 0);

  leaves.forEach((leaf, i) => {
    leaf.classList.toggle('is-active', i === active);
    leaf.classList.toggle('is-ahead', i > active);
    leaf.inert = i !== active;
    spines[i].classList.toggle('is-ahead', i > active);
    if (i === active) spines[i].setAttribute('aria-current', 'page');
    else spines[i].removeAttribute('aria-current');
  });
  themeColor.content = getComputedStyle(leaves[active]).backgroundColor;

  const tab = item && document.getElementById(`tab-${item}`);
  if (tab && leaves[active].contains(tab)) {
    select(tab);
    leaves[active].scrollTop = 0;
  }

  if (push && location.hash !== `#${hash}`) history.pushState(null, '', `#${hash}`);
  if (focus) leaves[active].focus({ preventScroll: true });
}

function step(by) {
  const next = leaves[activeIndex() + by];
  if (next) open(next.id, { push: true, focus: true });
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  open(link.hash.slice(1), { push: true, focus: true });
});

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.target.closest('input, .clusters')) return;
  if (event.key === 'ArrowRight') step(1);
  if (event.key === 'ArrowLeft') step(-1);
});

// Swipe between sections on touch screens, unless the finger is on something that scrolls sideways
let touch = null;
document.addEventListener('touchstart', (event) => {
  const blocked = event.touches.length > 1 || event.target.closest('input, .picker, .clusters, .spines');
  touch = blocked ? null : { x: event.touches[0].clientX, y: event.touches[0].clientY };
}, { passive: true });
document.addEventListener('touchend', (event) => {
  if (!touch) return;
  const dx = event.changedTouches[0].clientX - touch.x;
  const dy = event.changedTouches[0].clientY - touch.y;
  touch = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) step(dx < 0 ? 1 : -1);
}, { passive: true });

// Tabs: the project list and the experience chart work the same way
const siblings = (tab) => [...tab.closest('[role="tablist"]').querySelectorAll('[role="tab"]')];

function select(tab) {
  siblings(tab).forEach((other) => {
    const on = other === tab;
    other.setAttribute('aria-selected', on);
    other.tabIndex = on ? 0 : -1;
    document.getElementById(other.getAttribute('aria-controls')).hidden = !on;
  });
  // Keep the chosen project in view when the list is a sideways strip
  const list = tab.closest('.picker');
  if (list && list.scrollWidth > list.clientWidth) {
    list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  }
}

// Record the choice in the URL so it can be shared, without filling the back button
function choose(tab) {
  select(tab);
  const leaf = tab.closest('.leaf');
  history.replaceState(null, '', `#${leaf.id}/${tab.id.slice(4)}`);
  if (tab.closest('.picker')) {
    const top = tab.closest('.work-grid').offsetTop;
    if (leaf.scrollTop > top) leaf.scrollTop = top;
  }
}

document.querySelectorAll('[role="tablist"]').forEach((list) => {
  const tabs = [...list.querySelectorAll('[role="tab"]')];
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => choose(tab));
    tab.addEventListener('keydown', (event) => {
      const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!by) return;
      event.preventDefault();
      const next = tabs[(i + by + tabs.length) % tabs.length];
      choose(next);
      next.focus();
    });
  });
  select(tabs[0]);
});

// "Next" at the end of each project
const projects = [...document.querySelectorAll('.picker [role="tab"]')];
projects.forEach((tab, i) => {
  const next = projects[(i + 1) % projects.length];
  const button = document.querySelector(`#${tab.getAttribute('aria-controls')} .next`);
  button.textContent = `Next: ${next.firstChild.textContent}`;
  button.hidden = false;
  button.addEventListener('click', () => {
    choose(next);
    next.focus({ preventScroll: true });
  });
});

const syncToUrl = () => open(location.hash.slice(1));
window.addEventListener('popstate', syncToUrl);
syncToUrl();

// Normalization lab: the real NFC and NFD forms, computed in the browser
const input = document.getElementById('lab-input');
const view = document.getElementById('clusters');
const result = document.getElementById('lab-result');
const presets = [...document.querySelectorAll('.presets button')];
const encoder = new TextEncoder();

const letters = (text) => ('Segmenter' in Intl
  ? [...new Intl.Segmenter().segment(text)].map((part) => part.segment)
  : text.match(/\P{M}\p{M}*|\p{M}+/gu) || []);

const hex = (number, width) => number.toString(16).toUpperCase().padStart(width, '0');

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function codePoint(char, split) {
  const tile = element('div', split ? 'cp split' : 'cp');
  tile.append(
    element('b', '', /\p{M}/u.test(char) ? `\u25CC${char}` : char),
    element('span', '', `U+${hex(char.codePointAt(0), 4)}`),
    element('i', '', [...encoder.encode(char)].map((byte) => hex(byte, 2)).join(' ')),
  );
  return tile;
}

function renderLab() {
  const nfc = input.value.normalize('NFC');
  const nfd = input.value.normalize('NFD');

  view.replaceChildren(...letters(nfc).map((letter) => {
    const whole = [...letter];
    const parts = [...letter.normalize('NFD')];
    const column = element('div', 'cluster');
    for (const [form, other] of [[whole, parts], [parts, whole]]) {
      const row = element('div', 'form');
      row.append(...form.map((char) => codePoint(char, form === parts && !other.includes(char))));
      column.append(row);
    }
    return column;
  }));

  const points = [[...nfc].length, [...nfd].length];
  const bytes = [encoder.encode(nfc).length, encoder.encode(nfd).length];
  if (!nfc) result.textContent = 'Type a word to see how it is stored';
  else if (nfc === nfd) result.textContent = 'This text has nothing to split, so both forms are identical';
  else result.textContent = `Code points go from ${points[0]} to ${points[1]}, and bytes from ${bytes[0]} to ${bytes[1]}`;

  presets.forEach((button) => button.setAttribute('aria-pressed', button.dataset.text === nfc));
}

input.addEventListener('input', renderLab);
presets.forEach((button) => button.addEventListener('click', () => {
  input.value = button.dataset.text;
  renderLab();
}));
renderLab();

// Copy email
const copy = document.getElementById('copy');
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('vishalmurugan006@gmail.com');
    copy.textContent = 'Copied';
  } catch {
    copy.textContent = 'Copy failed';
  }
  setTimeout(() => { copy.textContent = 'Copy email'; }, 2000);
});
