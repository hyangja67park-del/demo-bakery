/* =========================================================
   ATELIER ONGI — app.js
   - Bake schedule + live open status (Asia/Seoul)
   - Menu tabs / sold-out state
   - Owner mode (localStorage): sold-out, notice, parking
   - Cake & group order summary generator
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- helpers ---------------- */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const won = (n) => n.toLocaleString('ko-KR');

  /* Korean particles: pick by the final syllable's batchim */
  const hasBatchim = (word) => {
    if (!word) return false;
    const c = word.charCodeAt(word.length - 1);
    if (c < 0xac00 || c > 0xd7a3) return false;
    return (c - 0xac00) % 28 !== 0;
  };
  const josa = (word, withB, withoutB) => (hasBatchim(word) ? withB : withoutB);
  const ro = (word) => {
    if (!word) return '로';
    const c = word.charCodeAt(word.length - 1);
    const batchim = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0;
    return (batchim === 0 || batchim === 8) ? '로' : '으로'; // ㄹ(8) also takes 로
  };

  const STORE = {
    owner: 'ongi.ownerMode',
    soldout: 'ongi.soldout',
    notice: 'ongi.notice',
    parking: 'ongi.parking'
  };

  const DEFAULTS = {
    notice: '오늘 오후 6시, 저녁 식사빵이 나옵니다. 주차장은 2층 뷰 라운지 이용 시 더 여유롭습니다.',
    parking: 'normal'
  };

  const PARK_LABEL = { free: '여유', normal: '보통', full: '만차' };

  const read = (key, fallback) => {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  };

  /* ---------------- data ---------------- */
  const BAKES = [
    { time: '09:00', name: '식빵 · 모닝롤', desc: '우유 식빵, 통밀 식빵, 버터 모닝롤', tag: '매일 아침' },
    { time: '11:00', name: '소금빵 · 크루아상', desc: '프랑스산 버터 82%, 소금빵 하루 200개 한정', tag: '인기' },
    { time: '13:00', name: '치아바타 · 바게트', desc: '올리브 치아바타, 파리 바게트, 캄파뉴', tag: '주말 인기' },
    { time: '15:30', name: '페이스트리 리필', desc: '시나몬 롤, 아몬드 크루아상, 파이', tag: '오후' },
    { time: '18:00', name: '저녁 식사빵', desc: '호밀 식빵, 치즈 브레첼, 포카치아', tag: '저녁' }
  ];

  const MENU = [
    /* 브레드 */
    { id: 'sourdough', cat: 'bread', name: '시그니처 사워도우', en: 'Signature Sourdough', desc: '48시간 저온 숙성 천연발효종. 껍질은 진하게, 속은 촉촉하게.', tags: ['천연발효', '비건', '48시간'], price: 9800, sign: true },
    { id: 'campagne', cat: 'bread', name: '통밀 캄파뉴', en: 'Whole Wheat Campagne', desc: '우리 밀 통밀 40%. 구수한 향과 묵직한 식감의 식사빵.', tags: ['통밀 40%', '비건'], price: 8500 },
    { id: 'milkbread', cat: 'bread', name: '우유 식빵', en: 'Milk Loaf', desc: '제주 우유와 발효버터로 사흘째에도 부드러운 식빵.', tags: ['우유', '버터', '계란'], price: 6800 },
    { id: 'ciabatta', cat: 'bread', name: '올리브 치아바타', en: 'Olive Ciabatta', desc: '그린올리브를 넣어 구운 쫀득한 이탈리안 빵. 샌드위치용으로도.', tags: ['올리브', '비건'], price: 5500 },
    { id: 'baguette', cat: 'bread', name: '파리 바게트', en: 'Paris Baguette', desc: '매일 오후 두 번 구워냅니다. 겉은 바삭, 속은 쫄깃.', tags: ['비건', '당일 판매'], price: 5800, soldout: true },
    { id: 'bretzel', cat: 'bread', name: '치즈 브레첼', en: 'Cheese Pretzel', desc: '그뤼에르 치즈를 듬뿍 올린 짭짤한 간식빵.', tags: ['치즈', '우유'], price: 4800 },

    /* 페이스트리 */
    { id: 'saltbread', cat: 'pastry', name: '소금빵', en: 'Salt Bread', desc: '버터 82% 프랑스산. 겉은 소금 결정, 속은 버터가 흐르는 온기 대표 메뉴.', tags: ['버터', '소금', '우유'], price: 3800, sign: true },
    { id: 'croissant', cat: 'pastry', name: '버터 크루아상', en: 'Butter Croissant', desc: '27겹으로 접어 구운 기본 크루아상. 아침 11시가 가장 맛있습니다.', tags: ['버터', '계란'], price: 4500 },
    { id: 'almond', cat: 'pastry', name: '아몬드 크루아상', en: 'Almond Croissant', desc: '아몬드 크림을 채우고 슬라이스 아몬드를 올려 두 번 구웠습니다.', tags: ['아몬드', '버터'], price: 5800 },
    { id: 'pistachio', cat: 'pastry', name: '피스타치오 크루아상', en: 'Pistachio Croissant', desc: '시칠리아 피스타치오 페이스트와 화이트 초콜릿.', tags: ['피스타치오', '견과류'], price: 6500, soldout: true },
    { id: 'cinnamon', cat: 'pastry', name: '시나몬 롤', en: 'Cinnamon Roll', desc: '계피 설탕을 말아 구운 롤. 크림치즈 프로스팅을 곁들여.', tags: ['계피', '크림치즈'], price: 5200 },
    { id: 'basque', cat: 'pastry', name: '바스크 치즈케이크', en: 'Basque Cheesecake', desc: '겉은 진하게 태우고 속은 반쯤 익힌 조각 케이크.', tags: ['크림치즈', '계란'], price: 6500 },

    /* 커피·음료 */
    { id: 'drip', cat: 'drink', name: '스페셜티 핸드드립', en: 'Hand Drip', desc: '에티오피아·콜롬비아 싱글 오리진. 오늘의 원두를 골라 드립니다.', tags: ['싱글 오리진', '산미'], price: 7000, sign: true },
    { id: 'latte', cat: 'drink', name: '온기 라떼', en: 'Ongi Latte', desc: '고소한 우유 거품과 다크 로스팅 에스프레소. 시그니처 블렌드.', tags: ['우유', '에스프레소'], price: 6000 },
    { id: 'einspanner', cat: 'drink', name: '아인슈페너', en: 'Einspänner', desc: '차갑게 식힌 커피 위에 단단한 크림을 올렸습니다.', tags: ['크림', '카페인'], price: 6500 },
    { id: 'mugwort', cat: 'drink', name: '쑥 라떼', en: 'Mugwort Latte', desc: '국내산 쑥을 갈아 넣은 봄의 향. 카페인 없이 따뜻하게.', tags: ['쑥', '무카페인'], price: 6500 },
    { id: 'grapefruit', cat: 'drink', name: '자몽 에이드', en: 'Grapefruit Ade', desc: '생자몽을 직접 짜 넣은 상큼한 탄산음료.', tags: ['자몽', '탄산'], price: 6800 },
    { id: 'matcha', cat: 'drink', name: '말차 크림 라떼', en: 'Matcha Cream Latte', desc: '우지 말차에 우유 거품을 두 겹으로. 덜 달게 조절 가능.', tags: ['말차', '우유'], price: 6800 },

    /* 홀케이크 */
    { id: 'figcake', cat: 'cake', name: '무화과 크림 케이크', en: 'Fig Cream Cake', desc: '생무화과와 마스카포네 크림. 1호 48,000원 / 2호 62,000원.', tags: ['무화과', '마스카포네', '예약'], price: 48000, sign: true },
    { id: 'earlgrey', cat: 'cake', name: '얼그레이 초코 케이크', en: 'Earl Grey Chocolate', desc: '얼그레이 시럽을 적신 시트와 다크 초콜릿 가나슈.', tags: ['초콜릿', '얼그레이'], price: 46000 },
    { id: 'basquewhole', cat: 'cake', name: '바스크 치즈케이크 (홀)', en: 'Basque Cheesecake', desc: '지름 18cm 홀 사이즈. 커팅 후 냉동 보관 2주.', tags: ['크림치즈', '글루텐프리'], price: 42000 },
    { id: 'carrot', cat: 'cake', name: '당근 케이크', en: 'Carrot Cake', desc: '호두와 당근을 넣고 크림치즈 프로스팅으로 마무리.', tags: ['당근', '호두', '크림치즈'], price: 39000 },
    { id: 'groupbox', cat: 'cake', name: '단체 빵 박스', en: 'Group Bread Box', desc: '30인 기준, 그날 구운 빵 6종을 한 상자에. 배달 가능.', tags: ['30인', '배달', '2일 전'], price: 120000 },
    { id: 'platter', cat: 'cake', name: '샌드위치 플래터', en: 'Sandwich Platter', desc: '20인 기준, 치아바타 샌드위치 4종과 과일 플래터.', tags: ['20인', '행사', '2일 전'], price: 150000 }
  ];

  const state = {
    cat: 'bread',
    owner: read(STORE.owner, false) === true,
    soldout: read(STORE.soldout, null) || {},
    notice: read(STORE.notice, DEFAULTS.notice),
    parking: read(STORE.parking, DEFAULTS.parking)
  };
  // seed default sold-out flags on first visit
  if (!read(STORE.soldout, null)) {
    MENU.forEach((m) => { if (m.soldout) state.soldout[m.id] = true; });
    write(STORE.soldout, state.soldout);
  }

  /* ---------------- toast ---------------- */
  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-on'), 2600);
  }

  /* ---------------- KST time ---------------- */
  function kstNow() {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(new Date());
    const get = (t) => Number(parts.find((p) => p.type === t).value);
    return { h: get('hour'), m: get('minute') };
  }
  const pad = (n) => String(n).padStart(2, '0');
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

  const OPEN = 9 * 60, BREAK_A = 15 * 60, BREAK_B = 15 * 60 + 30, CLOSE = 22 * 60;

  function statusInfo(now) {
    const t = now.h * 60 + now.m;
    if (t < OPEN) return { key: 'soon', label: '영업 준비 중', hint: '09:00 오픈' };
    if (t >= BREAK_A && t < BREAK_B) return { key: 'break', label: '브레이크', hint: '15:30 재개' };
    if (t >= CLOSE) return { key: 'closed', label: '오늘 영업 마감', hint: '내일 09:00 오픈' };
    return { key: 'open', label: '영업 중', hint: '22:00 마감' };
  }

  function bakePhase(now) {
    const t = now.h * 60 + now.m;
    let last = null, next = null;
    BAKES.forEach((b) => {
      const bt = toMin(b.time);
      if (bt <= t) last = b; else if (!next) next = b;
    });
    return { last, next, t };
  }

  function rel(minutes) {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    if (h > 0 && m > 0) return `${h}시간 ${m}분`;
    if (h > 0) return `${h}시간`;
    return `${m}분`;
  }

  /* ---------------- clock + status ---------------- */
  function renderClock() {
    const now = kstNow();
    const st = statusInfo(now);
    const clock = `${pad(now.h)}:${pad(now.m)}`;
    const phase = bakePhase(now);

    $('#statusClock').textContent = `${clock} 기준`;
    $('#parkTime').textContent = `${clock} 기준`;

    const badge = $('#statusBadge');
    badge.dataset.state = st.key;
    badge.innerHTML = `<i></i>${st.label}`;

    const pill = $('#openPill');
    pill.dataset.state = st.key;
    $('#openPillText').textContent = st.label;

    // next bake line
    const nextEl = $('#nextBake');
    if (st.key === 'closed') {
      nextEl.textContent = `내일 09:00 · ${BAKES[0].name}`;
    } else if (st.key === 'soon') {
      nextEl.textContent = `09:00 · ${BAKES[0].name}`;
    } else if (phase.next) {
      const diff = toMin(phase.next.time) - phase.t;
      nextEl.textContent = `${phase.next.time} · ${phase.next.name} (${rel(diff)} 후)`;
    } else {
      nextEl.textContent = `내일 09:00 · ${BAKES[0].name}`;
    }

    // live line under section intro
    const live = $('#schedLive');
    if (st.key === 'closed') {
      live.innerHTML = `지금 <b>${clock}</b> · 오늘 영업이 끝났습니다. 내일 <b>09:00</b> 첫 빵이 나옵니다.`;
    } else if (st.key === 'soon') {
      live.innerHTML = `지금 <b>${clock}</b> · <b>09:00</b>에 첫 빵이 나옵니다.`;
    } else if (st.key === 'break') {
      live.innerHTML = `지금 <b>${clock}</b> · 브레이크 타임입니다. <b>15:30</b>부터 다시 구워요.`;
    } else if (phase.last && phase.t - toMin(phase.last.time) <= 40) {
      live.innerHTML = `지금 <b>${clock}</b> · <b>${phase.last.time}</b>에 ${phase.last.name}이 막 나왔습니다.`;
    } else if (phase.next) {
      live.innerHTML = `지금 <b>${clock}</b> · 다음은 <b>${phase.next.time} ${phase.next.name}</b> (${rel(toMin(phase.next.time) - phase.t)} 후)`;
    } else {
      live.innerHTML = `지금 <b>${clock}</b> · 오늘 빵은 모두 나왔습니다.`;
    }

    // schedule rows
    const lastMin = phase.last ? toMin(phase.last.time) : -999;
    const freshNow = st.key === 'open' && phase.last && (phase.t - lastMin) <= 40;
    $$('#schedItems li').forEach((li) => {
      const bt = toMin(li.dataset.time);
      li.classList.toggle('is-now', freshNow && bt === lastMin);
      li.classList.toggle('is-past', !(freshNow && bt === lastMin) && bt <= phase.t);
      const tag = $('.sched-tag', li);
      if (!tag) return;
      if (freshNow && bt === lastMin) {
        tag.textContent = '지금 나왔어요';
        tag.classList.add('is-now-tag');
      } else if (bt <= phase.t) {
        tag.textContent = '오늘 완료';
        tag.classList.remove('is-now-tag');
      } else {
        tag.textContent = li.dataset.baseTag;
        tag.classList.remove('is-now-tag');
      }
    });

    // axis marker: 09:00 - 21:00 window
    const axis = $('#axisNow');
    if (axis) {
      const pct = Math.max(0, Math.min(100, ((phase.t - OPEN) / (21 * 60 - OPEN)) * 100));
      axis.style.left = pct + '%';
    }
  }

  function renderSchedule() {
    const ul = $('#schedItems');
    ul.innerHTML = BAKES.map((b) => `
      <li data-time="${b.time}" data-base-tag="${b.tag}">
        <span class="sched-time">${b.time}</span>
        <div>
          <p class="sched-name">${b.name}</p>
          <p class="sched-desc">${b.desc}</p>
        </div>
        <span class="sched-tag">${b.tag}</span>
      </li>`).join('');
  }

  /* ---------------- menu ---------------- */
  const CAT_KIND = { bread: 'Bread', pastry: 'Pastry', drink: 'Coffee & Tea', cake: 'Whole Cake' };

  function renderMenu() {
    const grid = $('#menuGrid');
    const items = MENU.filter((m) => m.cat === state.cat);
    grid.innerHTML = items.map((m) => {
      const out = !!state.soldout[m.id];
      return `
      <article class="menu-card${out ? ' is-soldout' : ''}" data-id="${m.id}">
        <div class="m-top">
          <span class="m-kind">${CAT_KIND[m.cat]}</span>
          ${m.sign ? '<span class="m-badge is-signature">SIGNATURE</span>' : ''}
          ${out ? '<span class="m-badge is-soldout">품절</span>' : ''}
        </div>
        <h3 class="m-name">${m.name}<span class="m-en">${m.en}</span></h3>
        <p class="m-desc">${m.desc}</p>
        <div class="m-tags">${m.tags.map((t) => `<span>${t}</span>`).join('')}</div>
        <div class="m-foot">
          <span class="m-price">${won(m.price)}<small>원</small></span>
          <span class="switch" hidden>
            <span class="switch-label">${out ? '품절' : '판매중'}</span>
            <button class="sw" role="switch" aria-checked="${out ? 'false' : 'true'}"
              aria-label="${m.name} 판매 상태" data-sw="${m.id}"></button>
          </span>
        </div>
      </article>`;
    }).join('');

    applyOwnerVisibility();
  }

  function setSoldout(id, out) {
    state.soldout[id] = out;
    write(STORE.soldout, state.soldout);
    const card = $(`.menu-card[data-id="${id}"]`);
    if (!card) return;
    card.classList.toggle('is-soldout', out);
    const sw = $('.sw', card);
    if (sw) sw.setAttribute('aria-checked', out ? 'false' : 'true');
    const label = $('.switch-label', card);
    if (label) label.textContent = out ? '품절' : '판매중';
    let badge = $('.m-badge.is-soldout', card);
    if (out && !badge) {
      const top = $('.m-top', card);
      badge = document.createElement('span');
      badge.className = 'm-badge is-soldout';
      badge.textContent = '품절';
      top.appendChild(badge);
    } else if (!out && badge) {
      badge.remove();
    }
    applyOwnerVisibility();
  }

  /* ---------------- owner mode ---------------- */
  function applyOwnerVisibility() {
    const on = state.owner;
    document.body.classList.toggle('owner-on', on);
    $('#ownerBar').hidden = !on;
    $('#ownerFab').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('#ownerFab').querySelector('.fab-text').textContent = on ? '사장님 모드 끄기' : '사장님 모드 체험';
    $('#statusOwnerHint').hidden = !on;
    $('#menuOwnerHint').hidden = !on;
    $('#parkOwner').hidden = !on;
    $$('.switch').forEach((s) => { s.hidden = !on; });
    if (!on && !$('#noticeEdit').hidden) closeNoticeEdit(true);
    if (on) $('#fabTip').hidden = true;
  }

  function setOwner(on, opts) {
    state.owner = on;
    write(STORE.owner, on);
    applyOwnerVisibility();
    if (!opts || !opts.silent) {
      toast(on ? '사장님 모드 — 품절·공지·주차를 직접 바꿔보세요' : '사장님 모드를 종료했습니다');
    }
  }

  /* notice */
  function renderNotice() {
    $('#noticeText').textContent = state.notice;
  }
  function openNoticeEdit() {
    if (!state.owner) return;
    const ta = $('#noticeEdit');
    ta.value = state.notice;
    ta.hidden = false;
    $('#noticeText').hidden = true;
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  function closeNoticeEdit(save) {
    const ta = $('#noticeEdit');
    if (ta.hidden) return;
    if (save === true) {
      const v = ta.value.replace(/\s+/g, ' ').trim();
      state.notice = v || DEFAULTS.notice;
      write(STORE.notice, state.notice);
      renderNotice();
    }
    ta.hidden = true;
    $('#noticeText').hidden = false;
  }

  /* parking */
  function setParking(level, opts) {
    state.parking = level;
    write(STORE.parking, level);
    $$('.park-pill').forEach((p) => {
      p.dataset.level = level;
      const b = p.querySelector('b');
      if (b) b.textContent = PARK_LABEL[level];
    });
    $$('#parkOwner .seg button').forEach((b) => {
      b.classList.toggle('is-on', b.dataset.level === level);
    });
    if (!opts || !opts.silent) toast(`주차장 혼잡도를 '${PARK_LABEL[level]}'${ro(PARK_LABEL[level])} 바꿨습니다`);
  }

  /* ---------------- order form ---------------- */
  const TIME_SLOTS = (() => {
    const out = [];
    for (let h = 10; h <= 19; h++) {
      out.push(`${pad(h)}:00`);
      if (h !== 19) out.push(`${pad(h)}:30`);
    }
    return out;
  })();

  function dateInputValue(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function kstToday() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date()); // YYYY-MM-DD
    return parts;
  }

  function initOrderForm() {
    const dateEl = $('#ofDate');
    const timeEl = $('#ofTime');

    // min pickup = today + 2 days (KST)
    const now = new Date();
    const kstStr = kstToday();
    const base = new Date(`${kstStr}T00:00:00+09:00`);
    const minDate = new Date(base.getTime() + 2 * 86400000);
    const defDate = new Date(base.getTime() + 3 * 86400000);
    dateEl.min = dateInputValue(minDate);
    dateEl.value = dateInputValue(defDate);

    timeEl.innerHTML = TIME_SLOTS.map((t) => `<option>${t}</option>`).join('');
    timeEl.value = '14:00';

    $$('#orderForm input, #orderForm select').forEach((el) => {
      el.addEventListener('input', updateSummary);
      el.addEventListener('change', updateSummary);
    });
    dateEl.addEventListener('change', () => {
      if (dateEl.value && dateEl.value < dateEl.min) {
        dateEl.value = dateEl.min;
        toast('케이크는 2일 전까지 예약할 수 있습니다');
      }
      updateSummary();
    });

    $('#ofItem').addEventListener('change', () => {
      const isGroup = $('#ofItem').selectedOptions[0].dataset.kind === 'group';
      $('#letteringField').style.opacity = isGroup ? '.4' : '1';
      $('#ofLettering').disabled = isGroup;
      updateSummary();
    });

    $('#copyBtn').addEventListener('click', () => {
      if (!validate()) return;
      copyText(summaryText(), '주문서를 복사했습니다 — 카카오톡 채널 @온기로 붙여넣으세요');
    });
    $('#smsBtn').addEventListener('click', (e) => {
      if (!validate()) { e.preventDefault(); return; }
      e.currentTarget.href = `sms:031-000-0000?&body=${encodeURIComponent(summaryText())}`;
    });

    updateSummary();
  }

  function koreanDate(v) {
    if (!v) return '';
    const d = new Date(`${v}T00:00:00+09:00`);
    const wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return `${v.replace(/-/g, '.')} (${wd})`;
  }

  function formValues() {
    const opt = $('#ofItem').selectedOptions[0];
    const [name, priceStr] = opt.value.split('|');
    return {
      date: $('#ofDate').value,
      time: $('#ofTime').value,
      item: name,
      price: Number(priceStr),
      qty: Number($('#ofQty').value),
      lettering: $('#ofLettering').value.trim(),
      request: $('#ofRequest').value.trim(),
      name: $('#ofName').value.trim(),
      phone: $('#ofPhone').value.trim()
    };
  }

  function totalOf(v) { return v.price * v.qty; }

  function summaryText() {
    const v = formValues();
    const lines = [
      '[아틀리에 온기 · 주문 요청]',
      `픽업     ${koreanDate(v.date)} ${v.time}`,
      `상품     ${v.item}${v.qty > 1 ? ` × ${v.qty}` : ''}`,
      v.lettering ? `레터링   ${v.lettering}` : null,
      v.request ? `요청     ${v.request}` : null,
      `주문자   ${v.name || '(이름)'} · ${v.phone || '(연락처)'}`,
      `금액     ${won(totalOf(v))}원`,
      '',
      '위 내용으로 예약 가능할까요?'
    ].filter((l) => l !== null);
    return lines.join('\n');
  }

  function updateSummary() {
    const v = formValues();
    $('#sumPrice').textContent = `${won(totalOf(v))}원`;
    const lines = [];
    const push = (k, val) => lines.push(`${k} ${val}`);
    push('픽업  ', `${koreanDate(v.date) || '—'} ${v.time}`);
    push('상품  ', `${v.item}${v.qty > 1 ? ` × ${v.qty}` : ''}`);
    if (v.lettering) push('레터링', v.lettering);
    if (v.request) push('요청  ', v.request);
    push('주문자', `${v.name || '—'} · ${v.phone || '—'}`);
    $('#sumBody').textContent = lines.join('\n');
  }

  function validate() {
    const v = formValues();
    const err = $('#formErr');
    const show = (msg) => {
      err.textContent = msg;
      err.hidden = false;
      return false;
    };
    if (!v.date) return show('픽업 날짜를 선택해 주세요.');
    if (v.date < $('#ofDate').min) return show('케이크는 2일 전까지 예약할 수 있습니다.');
    if (!v.name) return show('주문자 성함을 입력해 주세요.');
    if (v.phone.replace(/\D/g, '').length < 9) return show('연락처를 정확히 입력해 주세요.');
    err.hidden = true;
    return true;
  }

  function copyText(text, okMsg) {
    const done = () => toast(okMsg || '복사했습니다');
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('복사에 실패했습니다'); }
    document.body.removeChild(ta);
  }

  /* ---------------- interactions ---------------- */
  function initNav() {
    const burger = $('#burger');
    const nav = $('#nav');
    burger.addEventListener('click', () => {
      const open = nav.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
    });
    const closeNav = () => {
      nav.classList.remove('is-open');
      burger.setAttribute('aria-expanded', 'false');
      burger.setAttribute('aria-label', '메뉴 열기');
    };
    $$('#nav a').forEach((a) => a.addEventListener('click', closeNav));
  }

  function initReveal() {
    const items = $$('.reveal');
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      items.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    items.forEach((el) => io.observe(el));
  }

  function initHeader() {
    const head = $('#siteHead');
    const onScroll = () => {
      head.classList.toggle('is-stuck', window.scrollY > 12);
      document.body.classList.toggle('scrolled', window.scrollY > 320);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    // owner bar sits under the header: offset content
    const sync = () => {
      const bar = $('#ownerBar');
      document.documentElement.style.setProperty('--owner-offset', bar.hidden ? '0px' : bar.offsetHeight + 'px');
    };
    new MutationObserver(sync).observe($('#ownerBar'), { attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('resize', sync);
    sync();
  }

  /* ---------------- boot ---------------- */
  function boot() {
    renderSchedule();
    renderMenu();
    renderNotice();
    setParking(state.parking, { silent: true });
    applyOwnerVisibility();
    renderClock();
    setInterval(renderClock, 30000);

    initNav();
    initReveal();
    initHeader();
    initOrderForm();

    /* tabs */
    $$('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        if (tab.classList.contains('is-active')) return;
        $$('.tab').forEach((t) => {
          t.classList.remove('is-active');
          t.setAttribute('aria-selected', 'false');
        });
        tab.classList.add('is-active');
        tab.setAttribute('aria-selected', 'true');
        state.cat = tab.dataset.cat;
        renderMenu();
      });
    });

    /* menu switch (delegated) */
    $('#menuGrid').addEventListener('click', (e) => {
      const sw = e.target.closest('.sw');
      if (!sw || !state.owner) return;
      const id = sw.dataset.sw;
      const out = sw.getAttribute('aria-checked') === 'true'; // currently 판매중 -> becomes 품절
      setSoldout(id, out);
      const item = MENU.find((m) => m.id === id);
      const st = out ? '품절' : '판매중';
      toast(`${item ? item.name + josa(item.name, '을', '를') : '메뉴를'} ${st}${ro(st)} 바꿨습니다`);
    });

    /* owner controls */
    $('#ownerFab').addEventListener('click', () => setOwner(!state.owner));
    $('#ownerExit').addEventListener('click', () => setOwner(false));
    $('#ownerReset').addEventListener('click', () => {
      state.soldout = {};
      MENU.forEach((m) => { if (m.soldout) state.soldout[m.id] = true; });
      state.notice = DEFAULTS.notice;
      state.parking = DEFAULTS.parking;
      write(STORE.soldout, state.soldout);
      write(STORE.notice, state.notice);
      write(STORE.parking, state.parking);
      renderMenu();
      renderNotice();
      setParking(state.parking, { silent: true });
      toast('처음 상태로 되돌렸습니다');
    });

    /* notice editing */
    $('#noticeText').addEventListener('click', openNoticeEdit);
    $('#noticeText').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openNoticeEdit(); }
    });
    const ta = $('#noticeEdit');
    ta.addEventListener('blur', () => closeNoticeEdit(true));
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ta.blur(); }
      if (e.key === 'Escape') { e.preventDefault(); closeNoticeEdit(false); }
    });

    /* parking segmented */
    $$('#parkOwner .seg button').forEach((b) => {
      b.addEventListener('click', () => setParking(b.dataset.level));
    });

    /* address copy */
    $('#copyAddr').addEventListener('click', () => {
      copyText('경기도 남양주시 다산중앙로82번길 20 (아틀리에 온기)', '주소를 복사했습니다');
    });

    /* fab tip */
    const tip = $('#fabTip');
    const seen = (() => { try { return sessionStorage.getItem('ongi.tipSeen') === '1'; } catch (e) { return false; } })();
    if (!seen && !state.owner) {
      setTimeout(() => {
        if (!state.owner) {
          tip.hidden = false;
          setTimeout(() => { tip.hidden = true; }, 9000);
        }
      }, 4200);
    }
    $('#fabTipClose').addEventListener('click', () => {
      tip.hidden = true;
      try { sessionStorage.setItem('ongi.tipSeen', '1'); } catch (e) {}
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
