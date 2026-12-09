// 화면 공통 도구. 사용자 입력은 반드시 esc()로 인코딩한다 (CLAUDE.md 5장).
import { formatMoney } from './core/pricing.js';
import { stateLabel, FLOW, STATES } from './core/orderState.js';

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

// 태그드 템플릿: ${} 값은 자동 인코딩, raw()로 감싼 값만 그대로
const RAW = Symbol('raw');
export function raw(s) {
  return { [RAW]: true, s: String(s ?? '') };
}
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < vals.length) out += piece(vals[i]);
  });
  return raw(out);
}
function piece(v) {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) return v.map(piece).join('');
  if (typeof v === 'object' && v[RAW]) return v.s;
  return esc(v);
}
export function render(el, tpl) {
  el.innerHTML = piece(tpl);
}

export const money = (amt, cur) => formatMoney(amt, cur);

export function statusBadge(status) {
  return html`<span class="badge st-${status.toLowerCase()}">${stateLabel(status)}</span>`;
}

// 5단계 진행 표시 (가이드 4.3, US-08)
export function stepper(status) {
  if (status === 'CANCELED') return html`<div class="stepper canceled"><span>취소된 구매 건입니다</span></div>`;
  const cur = STATES[status].step;
  return html`<ol class="stepper">${FLOW.map((s) => {
    const st = STATES[s].step;
    const cls = st < cur ? 'done' : st === cur ? 'now' : '';
    return html`<li class="${cls}"><b>${st}</b><span>${STATES[s].label}</span></li>`;
  })}</ol>`;
}

export function fmtDateTime(iso) {
  if (!iso) return '-';
  return iso.replace('T', ' ').slice(0, 16);
}

let toastTimer;
export function toast(msg, kind = 'info') {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.className = `show ${kind}`;
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = ''), 3200);
}

export function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

export function qs(params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== '' && v !== undefined && v !== null) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
}

// 엑셀 다운로드 (SheetJS — docs/allowed-libs.md)
export function downloadXlsx(filename, sheetName, rows) {
  const XLSX = window.XLSX;
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  // writeFile 대신 직접 내려받기: 일부 브라우저에서 파일명이 "download"로 바뀌는 문제 방지 (BOLT-07)
  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function pager(page, totalPages, hrefFor) {
  if (totalPages <= 1) return '';
  const items = [];
  for (let i = 1; i <= totalPages; i++) items.push(html`<a class="${i === page ? 'on' : ''}" href="${hrefFor(i)}">${i}</a>`);
  return html`<nav class="pager">${items}</nav>`;
}

export function empty(msg) {
  return html`<div class="empty">${msg}</div>`;
}
