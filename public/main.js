const find = selector => document.querySelector(selector);
const login = find('#login');
const term = find('#term');
const password = find('#password');
const submit = find('#submit');
const school = find('#school').textContent;
let terms = [];

// Remove remembered passwords from the previous portal on this browser.
try {
  localStorage.removeItem('sp:local:smudphok:session');
  localStorage.removeItem('smudphok:session');
} catch { /* Browser storage may be disabled. */ }

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function renderTerm() {
  const selected = terms[term.selectedIndex];
  const rows = selected?.rows || [];
  find('#period').textContent = selected?.label || '';
  find('#summary').replaceChildren();
  if (selected) {
    for (const [label, value] of [
      ['GPA ภาคเรียนนี้', selected.gpa], ['GPAX สะสม', selected.gpax],
      ['หน่วยกิตภาคนี้', selected.units], ['หน่วยกิตสะสม', selected.totalCredits]
    ]) {
      const box = document.createElement('div');
      box.append(element('dt', label), element('dd', value));
      find('#summary').append(box);
    }
  }
  find('tbody').replaceChildren(...rows.map(row => {
    const tr = document.createElement('tr');
    tr.append(...[row.subject, row.credits, row.score, row.grade].map(value => element('td', value)));
    return tr;
  }));
  find('table').hidden = !rows.length;
  find('#note').hidden = !selected;
  find('#empty').hidden = Boolean(rows.length);
  find('#empty').textContent = selected ? 'ยังไม่มีผลการเรียนในภาคเรียนนี้' : 'ยังไม่มีข้อมูลภาคเรียน';
}

function showReport(data) {
  terms = data.terms;
  find('#school').textContent = data.school || school;
  find('#name').textContent = data.name;
  find('#info').textContent = ['รหัสนักเรียน ' + data.code, data.group,
    data.number != null && 'เลขที่ ' + data.number].filter(Boolean).join('  ·  ');
  term.replaceChildren(...terms.map(t => new Option(t.label)));
  term.selectedIndex = Math.max(0, terms.findIndex(t => t.current));
  term.hidden = !terms.length;
  renderTerm();
  login.hidden = true;
  find('#report').hidden = find('#logout').hidden = false;
  find('#title').focus();
}

function mask(visible) {
  password.type = visible ? 'text' : 'password';
  find('#toggle').textContent = visible ? 'ซ่อน' : 'แสดง';
  find('#toggle').setAttribute('aria-pressed', String(visible));
}

login.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  submit.textContent = 'กำลังโหลด…';
  find('#error').textContent = '';
  mask(false);
  try {
    const response = await fetch('/api/grades', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(login))),
      signal: AbortSignal.timeout(18000)
    });
    const data = await response.json();
    if (response.ok) {
      login.reset();
      showReport(data);
    } else {
      find('#error').textContent = data.error || 'เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่';
    }
  } catch {
    find('#error').textContent = 'เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่';
  } finally {
    submit.disabled = false;
    submit.textContent = 'ดูผลการเรียน';
  }
});

find('#toggle').onclick = () => mask(password.type === 'password');
term.onchange = renderTerm;
find('#print').onclick = () => window.print();
find('#logout').onclick = () => location.reload();
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
