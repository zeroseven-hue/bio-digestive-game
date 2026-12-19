/**
 * 🏆 BioGameSuite / ScoreSubmitModal (國中生物遊戲平台終極標準中介層模組)
 * 版本: v4.5 (真實題庫動態聯動 · 精選快問快答秒開 · 開局安全凍結守門員) (五大情境沉浸主題 · 全自動開局守門員 · 純數字選單 · 中途防手滑護城河 · 三階段動態結算 · 4大交機檢核)
 * 
 * 🎨 五大情境主題（外觀自動隨遊戲調配，底層標準 100% 嚴格統一）：
 * 1. 🕹️ 復古像素街機風 (Pixel) - 瑪利歐 (mario)、小精靈 (pacman)、下樓梯 (shaft)
 * 2. 🌿 森林萌系大地風 (Nature) - 淘氣豆 (bean)、羊羊農場 (escape-farm)、釣魚趣 (fishing)、植物大戰殭屍 (pvz)
 * 3. ⚔️ 中古奇幻冒險風 (Fantasy) - 勇者傳奇 (rpg)、古堡驚魂 (escape-castle)、愛麗絲 (escape-alice)、校園密室 (escape-school)
 * 4. 🍱 暖心工坊食堂風 (Warm) - 人體消化大冒險 (bio-digestive-game)、五界研究所 (bio-five-kingdoms-game)、珍珠奶茶 (boba-reaction-game)
 * 5. 🚀 深空星艦科技風 (Sci-Fi) - 黑洞 (blackhole)、器官防衛 (defender)、微觀細胞 (escape-micro)、侏儸紀 (jurassic)、大富翁 (monopoly)
 * 
 * 四大核心防線：
 * 1. 【一、開局登入介面絕對統一】：
 *    - 班級：701～710、7甲、7乙、7丙（送出時沿用既有 GAS 班級值）
 *    - 座號：兩位純數字補零 01~35 下拉選單（嚴禁出現「號」字）
 *    - 姓名：真實全名必填，灰色提示「請填寫真實姓名（如：陳小美）」
 *    - 單元：大廳一顯示單元（支援派卷鎖定）；大廳二獨立遊戲自動隱藏單元
 *    - 點擊下一步 ➔ 彈出【二次確認防滑錯 ＋ 課堂載具誠信公約】（核對【701-15 王小明】＋ 嚴禁看YouTube/拍照）
 * 2. 【二、遊戲中途防手滑護城河】：
 *    - 遊戲進行中攔截誤觸離開、上一頁、重整（beforeunload + popstate）
 *    - 支援 10 分鐘中斷快照原地恢復
 * 3. 【三、結算畫面三階段流暢體驗】：
 *    - 階段一：完賽自動背景 POST 至 GAS，按鈕立即鎖死反灰（📡 成績傳送中...），1秒內變身永久大綠勾徽章（🎉 ✅ 挑戰紀錄已登錄！）
 *    - 階段二：動態展開雙軌選擇（🚀 🔥 菁英加碼挑戰 10 題 vs 📱 準備交回平板）
 *    - 階段三：點提前交卷後展開【平板交回充電車前 · 4 大自我檢查守則】（1.關鬧鐘 2.清相簿 3.禁開非教學App 4.充電口朝外插妥線），一鍵鎖定抹除個資
 * 4. 【四、後端 GAS 與試算表精準對齊】：
 *    - 統一送往正式 /exec 端點，10 秒防灌水去重
 */
(function (global) {
  'use strict';

  const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbzDHUfJKbGtgfYM5a1PHpQzbW2JGZL3zFTh582r95vcOKupGRfZVa0ToHbbfX1MirzbbQ/exec';
  const DEFAULT_CLASSES = [
    '701', '702', '703', '704', '705', '706', '707', '708', '709', '710',
    '七甲', '七乙', '七丙'
  ];

  let currentStudent = { class: '', seat: '', name: '', unit: '', unitTitle: '' };
  let isGameActive = false;
  let isScoreSubmitted = false;
  let exitGuardEnabled = false;
  let pendingSubmission = false;

  const TABLET_TIMEOUT = 40 * 60 * 1000;
  const pageId = location.pathname.replace(/(?:index\.html)?$/, '').replace(/\/$/, '');
  const dispatchParams = new URLSearchParams(location.search);
  const dispatchUnit = dispatchParams.get('unit') || dispatchParams.get('file') || '';
  const isTeacherPreview = dispatchParams.get('preview') === 'teacher' && dispatchParams.get('student') !== '1';
  let teacherPreviewLaunched = false;
  const gameStorage = window.bioTabletStorage || {};
  const TABLET_KEY = 'bio_hall2_tablet_session_' + (gameStorage.id || pageId);
  const LAST_CLASS_KEY = TABLET_KEY + '_class';
  let tabletSession = readStored(localStorage, TABLET_KEY) || legacyTabletSession();
  let tabletVerified = false;
  let lastRoundSubmission;
  let expiryTimer;
  let progressActivity;
  const afterVerification = [];
  let submissionController;

  function readStored(storage, key) {
    try {
      return JSON.parse(storage.getItem(key));
    } catch (_) {
      return null;
    }
  }

  function legacyTabletSession() {
    const progress = readStored(localStorage, gameStorage.progressKey);
    const student = readStored(sessionStorage, 'bgs_active_session') ||
      readStored(sessionStorage, 'bgs_authed_student') ||
      readStored(localStorage, 'bio_student_profile') ||
      readStored(localStorage, gameStorage.identityKey) ||
      (gameStorage.progressHasIdentity ? progress?.profile : null);
    if (!student?.name) return null;
    return {
      student: { ...student, class: storageClass(student.class || student.className || student.cls), seat: String(student.seat || '').padStart(2, '0') },
      activeAt: Number(student.timestamp) || Date.parse(progress?.updatedAt || progress?.savedAt || progress?.createdAt) || Date.now(), pageId, dispatchUnit
    };
  }

  function storageClass(value) {
    return String(value || '').trim().replace(/班$/, '').replace(/^7([甲乙丙])$/, '七$1');
  }

  function displayClass(value) {
    return String(value || '').replace(/^七([甲乙丙])$/, '7$1');
  }

  function checkValidName(value) {
    return /^[\u4e00-\u9fa5]{2,5}$/.test(value) && !/(.)\1{2,}/.test(value);
  }

  function clearTablet() {
    gameStorage.onClear?.();
    clearTimeout(expiryTimer);
    submissionController?.abort();
    const localKeys = [
      TABLET_KEY, 'bio_student_profile', 'bgs_active_session', 'bgs_authed_student',
      LAST_CLASS_KEY, gameStorage.identityKey
    ];
    localKeys.filter(Boolean).forEach(key => localStorage.removeItem(key));
    if (gameStorage.preserveProfile) {
      const record = readStored(localStorage, gameStorage.progressKey);
      if (record) {
        delete record.round;
        localStorage.setItem(gameStorage.progressKey, JSON.stringify(record));
      }
    } else if (gameStorage.progressKey) {
      localStorage.removeItem(gameStorage.progressKey);
    }
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('bgs_last_sub_')) localStorage.removeItem(key);
    }
    ['bgs_active_session', 'bgs_authed_student']
      .forEach(key => sessionStorage.removeItem(key));
    tabletSession = null;
    progressActivity = null;
    tabletVerified = false;
    disableExitGuard();
  }

  function resetTablet(nextClass) {
    clearTablet();
    if (nextClass) localStorage.setItem(LAST_CLASS_KEY, nextClass);
    location.reload();
  }

  function confirmNextStudent() {
    if (confirm('確認清空本機的身分與作答資料，開始全新作答？')) resetTablet();
  }

  function checkBioSessionTimeout() {
    const progress = !tabletSession && readStored(localStorage, gameStorage.progressKey);
    const activeAt = tabletSession?.activeAt || progressActivity || Date.parse(progress?.updatedAt || progress?.savedAt || progress?.createdAt);
    if (!activeAt || Date.now() - activeAt < TABLET_TIMEOUT) return false;
    clearTablet();
    return true;
  }

  function scheduleExpiry() {
    clearTimeout(expiryTimer);
    const activeAt = tabletSession?.activeAt || progressActivity;
    if (activeAt) {
      expiryTimer = setTimeout(() => {
        if (checkBioSessionTimeout()) location.reload();
        else scheduleExpiry();
      }, Math.max(0, activeAt + TABLET_TIMEOUT - Date.now()));
    }
  }

  function saveTablet(student, result = null) {
    tabletSession = { student: { ...student }, activeAt: Date.now(), pageId, dispatchUnit, result };
    localStorage.setItem(TABLET_KEY, JSON.stringify(tabletSession));
    scheduleExpiry();
  }

  function touchTablet() {
    if (!tabletVerified || !tabletSession || document.hidden) return;
    if (checkBioSessionTimeout()) {
      location.reload();
      return;
    }
    if (Date.now() - tabletSession.activeAt < 1000) return;
    tabletSession.activeAt = Date.now();
    localStorage.setItem(TABLET_KEY, JSON.stringify(tabletSession));
    scheduleExpiry();
  }

  const requestedReset = ['reset', 'fresh'].some(key => dispatchParams.get(key) === '1');
  if (isTeacherPreview) {
    // 教師預覽模式：不讀寫學生平板 session，避免覆蓋課堂資料
    sessionStorage.removeItem('bgs_active_session');
    sessionStorage.removeItem('bgs_authed_student');
  } else if (requestedReset) {
    clearTablet();
    const url = new URL(location.href);
    url.searchParams.delete('reset');
    url.searchParams.delete('fresh');
    history.replaceState(history.state, '', url);
  } else {
    checkBioSessionTimeout();
    if (tabletSession) localStorage.setItem(TABLET_KEY, JSON.stringify(tabletSession));
    // 舊遊戲會讀取這兩個鍵並直接開局。覆核前先移除，驗證開局後再寫入。
    sessionStorage.removeItem('bgs_active_session');
    sessionStorage.removeItem('bgs_authed_student');
    scheduleExpiry();
  }

  function identityDialog(id, theme, title, student, actions) {
    const dialog = document.createElement('dialog');
    injectSuiteStyles();
    dialog.id = id;
    dialog.className = 'bgs-overlay bgs-overlay-' + theme.id;
    dialog.setAttribute('aria-labelledby', id + 'Title');
    dialog.setAttribute('aria-describedby', id + 'Details');
    dialog.innerHTML = `
      <div class="bgs-card bgs-theme-${theme.id}">
        <h2 class="bgs-title" id="${id}Title"></h2>
        <p class="bgs-subtitle" id="${id}Details" data-identity></p>
      </div>`;
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('[data-identity]').textContent =
      `班級：${displayClass(student.class)}　座號：${student.seat}　姓名：${student.name}`;
    for (const [label, action] of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bgs-btn bgs-btn-primary';
      button.textContent = label;
      button.addEventListener('click', () => {
        dialog.close();
        dialog.remove();
        action();
      });
      dialog.firstElementChild.appendChild(button);
    }
    dialog.addEventListener('cancel', event => event.preventDefault());
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  function verifyTablet(options, onVerified) {
    if (!tabletSession || tabletVerified) {
      onVerified();
      return;
    }
    afterVerification.push(onVerified);
    if (document.getElementById('identityVerifyModal')) return;
    const student = tabletSession.student;
    if (!student.class || !student.seat || !student.name) {
      // 草稿尚無完整身分，直接回到乾淨輸入頁。
      clearTablet();
      afterVerification.splice(0).forEach(resume => resume());
      return;
    }
    identityDialog('identityVerifyModal', resolveTheme(options), '請覆核平板上的學生身分', student, [
      ['🙋‍♂️ 我是該生，繼續作答', () => {
        if (checkBioSessionTimeout()) {
          location.reload();
          return;
        }
        tabletVerified = true;
        touchTablet();
        afterVerification.splice(0).forEach(resume => resume());
      }],
      ['🔄 不是我！我是新同學（一鍵清空上一位）', () => resetTablet()]
    ]);
  }

  function setNextStudentShortcut(show, theme = resolveTheme({}), group = false) {
    let footer = document.getElementById('bgsTabletFooter');
    if (!footer && !show) return;
    if (!footer) {
      footer = document.createElement('footer');
      footer.id = 'bgsTabletFooter';
      footer.className = 'bgs-theme-' + theme.id;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bgs-btn bgs-btn-primary';
      button.id = 'btnNextStudentInline';
      button.addEventListener('click', confirmNextStudent);
      footer.appendChild(button);
      document.body.appendChild(footer);
    }
    footer.firstElementChild.textContent = group ? '🔄 換下一組同學（清空平板）' : '🔄 換下一位同學（清空平板）';
    footer.firstElementChild.hidden = !show;
    footer.hidden = !show;
  }

  function bindIdentityDraft(classSel, seatSel, nameInp) {
    // input 會早於 change；只從座號、姓名欄位接收 input。
    const save = () => {
      if (!nameInp.value.trim() && !tabletSession) return;
      tabletVerified = true;
      saveTablet({ ...currentStudent, class: classSel.value, seat: seatSel.value, name: nameInp.value.trim() });
    };
    classSel.addEventListener('change', () => {
      const oldStudent = tabletSession?.student;
      const newClass = classSel.value;
      if (oldStudent?.class && oldStudent.class !== newClass && (oldStudent.seat || oldStudent.name)) {
        const switchClass = confirm(`⚠️ 系統偵測到班級已切換為【${displayClass(newClass)} 班】！\n是否清空上一班（${displayClass(oldStudent.class)} 班）的座號姓名與作答紀錄，開始全新作答？`);
        if (switchClass) resetTablet(newClass);
        else classSel.value = oldStudent.class;
        return;
      }
      save();
    });
    seatSel.addEventListener('change', save);
    nameInp.addEventListener('input', save);
  }

  function handleTabletWake() {
    if (document.hidden) return;
    if (checkBioSessionTimeout()) {
      location.reload();
      return;
    }
    if (tabletSession && !tabletVerified) verifyTablet({}, () => touchTablet());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) tabletVerified = false;
    else handleTabletWake();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) {
      tabletVerified = false;
      handleTabletWake();
    }
  });
  window.addEventListener('storage', event => {
    if ((event.key === TABLET_KEY && !event.newValue) || event.key === null) {
      if (tabletSession) {
        clearTimeout(expiryTimer);
        submissionController?.abort();
        disableExitGuard();
        sessionStorage.removeItem('bgs_active_session');
        sessionStorage.removeItem('bgs_authed_student');
        location.reload();
      }
    }
  });
  ['pointerdown', 'keydown', 'input'].forEach(type => {
    document.addEventListener(type, touchTablet, { capture: true, passive: true });
  });

  // ⚡ 0ms 立即壓制任何既有舊版開局卡片（徹底杜絕畫面閃爍與干擾）
  try {
    const antiFlash = document.createElement('style');
    antiFlash.id = 'bgsAntiFlash';
    antiFlash.textContent = '#setup-screen, #start-modal, #setupCard, #startScreen, .legacy-setup { display: none !important; }';
    if (document.head) {
      document.head.appendChild(antiFlash);
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        if (!document.getElementById('bgsAntiFlash') && document.head) {
          document.head.appendChild(antiFlash);
        }
      });
    }
  } catch (_) {}

  // 🎨 五大情境主題設定檔
    const THEME_CONFIGS = {
    pixel: {
      id: 'pixel',
      name: '活力童趣街機風',
      icon: '🍄',
      subtitle: '任天堂經典闖關 · 請輸入身分登入',
      confirmSubtitle: '防滑錯確認 · 準備投幣進入冒險世界',
      settleTitle: '🏆 關卡通關 CLEAR！',
      loginBtnText: '下一步：核對身分與公約 ➜',
      startBtnText: '🍄 活力出擊！遵守公約開始冒險',
      accentColor: '#d97706',
      cardBorder: '#f59e0b',
      badgeBg: '#fffbeb'
    },
    nature: {
      id: 'nature',
      name: '清新森林自然風',
      icon: '🌿',
      subtitle: '生態探險任務 · 請輸入身分登入',
      confirmSubtitle: '防滑錯確認 · 戴上探險帽準備出發',
      settleTitle: '🌻 生態調查圓滿完成！',
      loginBtnText: '下一步：核對身分與公約 ➜',
      startBtnText: '🎒 踏上旅程！遵守公約出發探險',
      accentColor: '#16a34a',
      cardBorder: '#22c55e',
      badgeBg: '#f0fdf4'
    },
    fantasy: {
      id: 'fantasy',
      name: '典雅古羊皮紙公會',
      icon: '⚔️',
      subtitle: '冒險者公會登錄 · 請輸入身分登入',
      confirmSubtitle: '防滑錯確認 · 羊皮契約簽署即刻生效',
      settleTitle: '👑 勇者遠征大獲全勝！',
      loginBtnText: '下一步：核對身分與公約 ➜',
      startBtnText: '🛡️ 拔出寶劍！遵守契約踏上征途',
      accentColor: '#b45309',
      cardBorder: '#d97706',
      badgeBg: '#fefce8'
    },
    warm: {
      id: 'warm',
      name: '日系明亮暖木工坊',
      icon: '🍱',
      subtitle: '課堂實驗工坊 · 請輸入身分登入',
      confirmSubtitle: '防滑錯確認 · 主廚配方研究即將啟動',
      settleTitle: '🍵 特餐調配圓滿出爐！',
      loginBtnText: '下一步：核對身分與公約 ➜',
      startBtnText: '🔥 開火上菜！遵守公約開始研究',
      accentColor: '#ea580c',
      cardBorder: '#f97316',
      badgeBg: '#fff7ed'
    },
    scifi: {
      id: 'scifi',
      name: '清透冰川科技風',
      icon: '🚀',
      subtitle: '星艦生物資料庫 · 請輸入身分登入',
      confirmSubtitle: '防滑錯確認 · 避免成績登記至其他同學座號',
      settleTitle: '🏆 挑戰圓滿結算！',
      loginBtnText: '下一步：核對身分與公約 ➜',
      startBtnText: '🚀 我已核對身分並遵守公約，開始出擊！',
      accentColor: '#0284c7',
      cardBorder: '#0284c7',
      badgeBg: '#e0f2fe'
    }
  };

  function resolveTheme(options) {
    if (options && options.theme && THEME_CONFIGS[options.theme]) {
      return THEME_CONFIGS[options.theme];
    }
    if (window.BGS_THEME && THEME_CONFIGS[window.BGS_THEME]) {
      return THEME_CONFIGS[window.BGS_THEME];
    }

    const path = (location.pathname || '').toLowerCase();
    const href = (location.href || '').toLowerCase();
    const title = (document.title || '').toLowerCase();
    const gTitle = (options && options.gameTitle ? options.gameTitle : '').toLowerCase();

    // 1. Pixel (復古像素街機風)
    if (path.includes('/mario') || path.includes('/pacman') || path.includes('/shaft') ||
        title.includes('瑪利歐') || title.includes('小精靈') || title.includes('下樓梯') ||
        gTitle.includes('瑪利歐') || gTitle.includes('小精靈') || gTitle.includes('下樓梯')) {
      return THEME_CONFIGS.pixel;
    }

    // 2. Nature (森林萌系大地風)
    if (path.includes('/bean') || path.includes('/escape-farm') || path.includes('/fishing') || path.includes('/pvz') ||
        title.includes('淘氣豆') || title.includes('農場') || title.includes('釣魚') || title.includes('植物大戰') ||
        gTitle.includes('淘氣豆') || gTitle.includes('農場') || gTitle.includes('釣魚') || gTitle.includes('植物大戰')) {
      return THEME_CONFIGS.nature;
    }

    // 3. Fantasy (中古奇幻冒險風)
    if (path.includes('/rpg') || path.includes('/escape-castle') || path.includes('/escape-alice') || path.includes('/escape-school') ||
        title.includes('勇者') || title.includes('古堡') || title.includes('愛麗絲') || title.includes('密室') ||
        gTitle.includes('勇者') || gTitle.includes('古堡') || gTitle.includes('愛麗絲') || gTitle.includes('密室')) {
      return THEME_CONFIGS.fantasy;
    }

    // 4. Warm (暖心工坊食堂風)
    if (path.includes('digestive') || path.includes('kingdom') || path.includes('boba') ||
        title.includes('消化') || title.includes('五界') || title.includes('珍奶') || title.includes('珍珠奶茶') || title.includes('食堂') ||
        gTitle.includes('消化') || gTitle.includes('五界') || gTitle.includes('珍奶') || gTitle.includes('珍珠奶茶') || gTitle.includes('食堂')) {
      return THEME_CONFIGS.warm;
    }

    // 5. Default Sci-Fi (深空星艦科技風)
    return THEME_CONFIGS.scifi;
  }

  function injectSuiteStyles() {
    if (document.getElementById('bioSuiteStyles')) return;
    const style = document.createElement('style');
    style.id = 'bioSuiteStyles';
    style.textContent = `
      /* ==========================================================================
         BGS BASE RESET & OVERLAY
         ========================================================================== */
      dialog.bgs-overlay {
        border: 0;
        color: inherit;
        width: 100%;
        max-width: 100%;
        height: 100%;
        max-height: 100%;
        box-sizing: border-box;
      }
      #identityVerifyModal::backdrop { background: #111827; }
      .bgs-name-warning { color: #b91c1c; }
      .bgs-overlay .bgs-input, .bgs-overlay .bgs-select {
        min-width: 0;
        max-width: 100%;
        font-size: max(16px, 1rem);
      }
      #bgsTabletFooter {
        position: fixed;
        z-index: 999998;
        inset-inline-end: 12px;
        bottom: max(12px, env(safe-area-inset-bottom));
        width: min(320px, calc(100% - 24px));
      }
      #bgsTabletFooter[hidden], #btnNextStudentInline[hidden] { display: none !important; }
      .bgs-overlay {
        background: rgba(248, 250, 252, 0.88);
        position: fixed;
        top: 0; left: 0; right: 0; bottom: 0;
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        overflow-y: auto;
        z-index: 999999;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft JhengHei", sans-serif;
        padding: 16px;
        box-sizing: border-box;
      }
      .bgs-card {
        width: 100%;
        max-width: 480px;
        max-height: 92vh;
        overflow-y: auto;
        padding: 26px 24px;
        border-radius: 24px;
        animation: bgsPopIn 0.28s cubic-bezier(0.175, 0.885, 0.32, 1.275);
        box-sizing: border-box;
      }
      @keyframes bgsPopIn {
        from { transform: scale(0.9); opacity: 0; }
        to { transform: scale(1); opacity: 1; }
      }
      @keyframes bgsFadeDown {
        from { opacity: 0; transform: translateY(-10px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .bgs-title {
        font-size: 1.4rem;
        font-weight: 900;
        text-align: center;
        margin: 0 0 6px 0;
      }
      .bgs-subtitle {
        font-size: 0.9rem;
        text-align: center;
        margin: 0 0 16px 0;
        line-height: 1.4;
      }
      .bgs-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-bottom: 12px;
      }
      .bgs-form-group {
        margin-bottom: 14px;
        text-align: left;
      }
      .bgs-label {
        display: block;
        font-size: 0.88rem;
        font-weight: 800;
        margin-bottom: 6px;
      }
      .bgs-input, .bgs-select {
        width: 100%;
        padding: 12px 14px;
        border-radius: 12px;
        font-size: 0.98rem;
        font-weight: 600;
        box-sizing: border-box;
        outline: none;
        transition: all 0.2s ease;
      }
      .bgs-unit-badge {
        border-radius: 12px;
        padding: 11px 14px;
        font-size: 0.95rem;
        font-weight: 800;
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 14px;
      }
      .bgs-contract-box {
        border-radius: 16px;
        padding: 14px 16px;
        margin-bottom: 18px;
        text-align: left;
      }
      .bgs-contract-title {
        font-size: 0.95rem;
        font-weight: 900;
        margin-bottom: 6px;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .bgs-contract-item {
        font-size: 0.85rem;
        line-height: 1.55;
        margin-bottom: 4px;
      }
      .bgs-btn {
        width: 100%;
        padding: 14px;
        border-radius: 14px;
        font-size: 1.05rem;
        font-weight: 900;
        border: none;
        cursor: pointer;
        display: flex;
        justify-content: center;
        align-items: center;
        gap: 8px;
        transition: all 0.2s ease;
        box-sizing: border-box;
        margin-top: 8px;
      }
      .bgs-btn-subtle {
        background: #f1f5f9;
        color: #475569;
        border: 1px solid #cbd5e1;
        font-size: 0.92rem;
      }
      .bgs-btn-locked {
        background: #e2e8f0 !important;
        color: #94a3b8 !important;
        border: 1.5px solid #cbd5e1 !important;
        cursor: not-allowed !important;
        box-shadow: none !important;
      }
      .bgs-badge-success {
        border-radius: 16px;
        padding: 15px;
        text-align: center;
        font-size: 1.15rem;
        font-weight: 900;
        margin-bottom: 14px;
        animation: bgsPopIn 0.3s ease;
      }
      .bgs-checklist-card {
        border-radius: 20px;
        padding: 18px;
        margin-bottom: 16px;
        text-align: left;
        animation: bgsFadeDown 0.3s ease;
      }
      .bgs-checklist-title {
        font-size: 1.1rem;
        font-weight: 900;
        margin-bottom: 12px;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .bgs-checklist-item {
        border-radius: 12px;
        padding: 12px 14px;
        margin-bottom: 9px;
      }
      .bgs-checklist-item strong {
        display: block;
        font-size: 0.92rem;
        font-weight: 800;
        margin-bottom: 3px;
      }
      .bgs-checklist-item p {
        margin: 0;
        font-size: 0.84rem;
        line-height: 1.45;
      }
      .bgs-hardware-notice {
        border-radius: 10px;
        padding: 10px 14px;
        font-size: 0.85rem;
        font-weight: 800;
        text-align: center;
        margin-top: 12px;
      }

      /* ==========================================================================
         🎨 1. NATURE 主題 (清新明亮森林白) 🌿
         ========================================================================== */
      
      .bgs-overlay-nature { background: rgba(236, 253, 245, 0.88) !important; }
      .bgs-overlay-pixel { background: rgba(254, 243, 199, 0.88) !important; }
      .bgs-overlay-warm { background: rgba(255, 247, 237, 0.88) !important; }
      .bgs-overlay-fantasy { background: rgba(254, 252, 232, 0.88) !important; }
      .bgs-overlay-scifi { background: rgba(15, 23, 42, 0.92) !important; }
      .bgs-overlay:has(.bgs-theme-nature) {
        background: rgba(236, 253, 245, 0.85);
      }
      .bgs-theme-nature {
        background: #ffffff;
        border: 3px solid #22c55e;
        border-radius: 26px;
        box-shadow: 0 25px 60px rgba(22, 163, 74, 0.2), 0 4px 16px rgba(0,0,0,0.06);
        color: #14532d;
      }
      .bgs-theme-nature .bgs-title { color: #15803d; text-shadow: none; }
      .bgs-theme-nature .bgs-subtitle { color: #166534; }
      .bgs-theme-nature .bgs-label { color: #14532d; }
      .bgs-theme-nature .bgs-input, .bgs-theme-nature .bgs-select {
        background: #f0fdf4;
        border: 2px solid #86efac;
        color: #14532d;
      }
      .bgs-theme-nature .bgs-input::placeholder { color: #86efac; }
      .bgs-theme-nature .bgs-input:focus, .bgs-theme-nature .bgs-select:focus {
        border-color: #22c55e;
        background: #ffffff;
        box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.25);
      }
      .bgs-theme-nature .bgs-theme-tag {
        background: #dcfce7;
        border: 1.5px solid #22c55e;
        color: #15803d;
      }
      .bgs-theme-nature .bgs-unit-badge {
        background: #f0fdf4;
        border: 2px solid #22c55e;
        color: #15803d;
      }
      .bgs-theme-nature .bgs-contract-box {
        background: #fff7ed;
        border: 2px dashed #f97316;
      }
      .bgs-theme-nature .bgs-contract-title { color: #c2410c; }
      .bgs-theme-nature .bgs-contract-item { color: #9a3412; }
      .bgs-theme-nature .bgs-btn-primary {
        background: linear-gradient(135deg, #22c55e, #16a34a);
        color: #ffffff;
        box-shadow: 0 6px 20px rgba(22, 163, 74, 0.35);
      }
      .bgs-theme-nature .bgs-btn-primary:hover {
        background: linear-gradient(135deg, #16a34a, #15803d);
      }
      .bgs-theme-nature .bgs-badge-success {
        background: #f0fdf4;
        border: 2.5px solid #22c55e;
        color: #15803d;
        box-shadow: 0 4px 16px rgba(34, 197, 94, 0.2);
      }
      .bgs-theme-nature .bgs-btn-stage2-extra {
        background: linear-gradient(135deg, #eab308, #ca8a04);
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(202, 138, 4, 0.35);
      }
      .bgs-theme-nature .bgs-btn-stage2-return {
        background: linear-gradient(135deg, #16a34a, #15803d);
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(22, 163, 74, 0.35);
      }
      .bgs-theme-nature .bgs-checklist-card {
        background: #f0fdf4;
        border: 2.5px solid #22c55e;
        box-shadow: 0 4px 16px rgba(34, 197, 94, 0.15);
      }
      .bgs-theme-nature .bgs-checklist-title { color: #15803d; }
      .bgs-theme-nature .bgs-checklist-item {
        background: #ffffff;
        border: 1.5px solid #bbf7d0;
      }
      .bgs-theme-nature .bgs-checklist-item strong { color: #15803d; }
      .bgs-theme-nature .bgs-checklist-item p { color: #374151; }
      .bgs-theme-nature .bgs-hardware-notice {
        background: #fef9c3;
        border: 1.5px dashed #ca8a04;
        color: #854d0e;
      }

      /* ==========================================================================
         🎨 2. PIXEL 主題 (活力明亮金黃街機風) 🍄 (告別沉重黑底配紅字)
         ========================================================================== */
      .bgs-overlay:has(.bgs-theme-pixel) {
        background: rgba(254, 243, 199, 0.85);
      }
      .bgs-theme-pixel {
        background: #ffffff;
        border: 4px solid #f59e0b;
        border-radius: 18px;
        box-shadow: 0 25px 60px rgba(245, 158, 11, 0.25), 0 4px 16px rgba(0,0,0,0.06);
        color: #451a03;
      }
      .bgs-theme-pixel .bgs-title {
        color: #dc2626;
        text-shadow: 1px 1px 0 #fbbf24;
        letter-spacing: 0.5px;
      }
      .bgs-theme-pixel .bgs-subtitle { color: #b45309; }
      .bgs-theme-pixel .bgs-label { color: #78350f; }
      .bgs-theme-pixel .bgs-input, .bgs-theme-pixel .bgs-select {
        background: #fffbeb;
        border: 2px solid #f59e0b;
        border-radius: 10px;
        color: #451a03;
      }
      .bgs-theme-pixel .bgs-input::placeholder { color: #d97706; }
      .bgs-theme-pixel .bgs-input:focus, .bgs-theme-pixel .bgs-select:focus {
        border-color: #d97706;
        background: #ffffff;
        box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.35);
      }
      .bgs-theme-pixel .bgs-theme-tag {
        background: #fef3c7;
        border: 2px solid #f59e0b;
        color: #b45309;
      }
      .bgs-theme-pixel .bgs-unit-badge {
        background: #fffbeb;
        border: 2px solid #f59e0b;
        color: #92400e;
      }
      .bgs-theme-pixel .bgs-contract-box {
        background: #fee2e2;
        border: 2px dashed #ef4444;
        border-radius: 12px;
      }
      .bgs-theme-pixel .bgs-contract-title { color: #dc2626; }
      .bgs-theme-pixel .bgs-contract-item { color: #991b1b; }
      .bgs-theme-pixel .bgs-btn-primary {
        background: linear-gradient(135deg, #ef4444, #dc2626);
        border: 2px solid #fca5a5;
        border-radius: 12px;
        color: #ffffff;
        box-shadow: 0 6px 20px rgba(220, 38, 38, 0.35);
        text-shadow: 1px 1px 0 #991b1b;
      }
      .bgs-theme-pixel .bgs-btn-primary:hover {
        background: linear-gradient(135deg, #dc2626, #b91c1c);
      }
      .bgs-theme-pixel .bgs-badge-success {
        background: #fffbeb;
        border: 3px solid #f59e0b;
        color: #b45309;
        box-shadow: 0 4px 16px rgba(245, 158, 11, 0.25);
      }
      .bgs-theme-pixel .bgs-btn-stage2-extra {
        background: linear-gradient(135deg, #f59e0b, #d97706);
        border: 2px solid #fde68a;
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(245, 158, 11, 0.4);
      }
      .bgs-theme-pixel .bgs-btn-stage2-return {
        background: linear-gradient(135deg, #ef4444, #dc2626);
        border: 2px solid #fca5a5;
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(220, 38, 38, 0.4);
      }
      .bgs-theme-pixel .bgs-checklist-card {
        background: #fffbeb;
        border: 3px solid #f59e0b;
        border-radius: 16px;
      }
      .bgs-theme-pixel .bgs-checklist-title { color: #b45309; }
      .bgs-theme-pixel .bgs-checklist-item {
        background: #ffffff;
        border: 1.5px solid #fed7aa;
      }
      .bgs-theme-pixel .bgs-checklist-item strong { color: #dc2626; }
      .bgs-theme-pixel .bgs-checklist-item p { color: #451a03; }
      .bgs-theme-pixel .bgs-hardware-notice {
        background: #fee2e2;
        border: 1.5px dashed #f87171;
        color: #991b1b;
      }

      /* ==========================================================================
         🎨 3. WARM 主題 (日系明亮暖木工坊風) 🍱
         ========================================================================== */
      .bgs-overlay:has(.bgs-theme-warm) {
        background: rgba(255, 247, 237, 0.88);
      }
      .bgs-theme-warm {
        background: #ffffff;
        border: 3px solid #ea580c;
        border-radius: 24px;
        box-shadow: 0 25px 60px rgba(234, 88, 12, 0.2), 0 4px 16px rgba(0,0,0,0.06);
        color: #431407;
      }
      .bgs-theme-warm .bgs-title { color: #ea580c; text-shadow: none; }
      .bgs-theme-warm .bgs-subtitle { color: #c2410c; }
      .bgs-theme-warm .bgs-label { color: #7c2d12; }
      .bgs-theme-warm .bgs-input, .bgs-theme-warm .bgs-select {
        background: #fff7ed;
        border: 2px solid #fdba74;
        color: #431407;
      }
      .bgs-theme-warm .bgs-input::placeholder { color: #fdba74; }
      .bgs-theme-warm .bgs-input:focus, .bgs-theme-warm .bgs-select:focus {
        border-color: #ea580c;
        background: #ffffff;
        box-shadow: 0 0 0 3px rgba(234, 88, 12, 0.25);
      }
      .bgs-theme-warm .bgs-theme-tag {
        background: #ffedd5;
        border: 1.5px solid #ea580c;
        color: #c2410c;
      }
      .bgs-theme-warm .bgs-unit-badge {
        background: #fff7ed;
        border: 2px solid #ea580c;
        color: #9a3412;
      }
      .bgs-theme-warm .bgs-contract-box {
        background: #ffedd5;
        border: 2px dashed #f97316;
      }
      .bgs-theme-warm .bgs-contract-title { color: #c2410c; }
      .bgs-theme-warm .bgs-contract-item { color: #9a3412; }
      .bgs-theme-warm .bgs-btn-primary {
        background: linear-gradient(135deg, #f97316, #ea580c);
        color: #ffffff;
        box-shadow: 0 6px 20px rgba(234, 88, 12, 0.35);
      }
      .bgs-theme-warm .bgs-btn-primary:hover {
        background: linear-gradient(135deg, #ea580c, #c2410c);
      }
      .bgs-theme-warm .bgs-badge-success {
        background: #fff7ed;
        border: 2.5px solid #ea580c;
        color: #c2410c;
        box-shadow: 0 4px 16px rgba(234, 88, 12, 0.2);
      }
      .bgs-theme-warm .bgs-btn-stage2-extra {
        background: linear-gradient(135deg, #f59e0b, #d97706);
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(245, 158, 11, 0.35);
      }
      .bgs-theme-warm .bgs-btn-stage2-return {
        background: linear-gradient(135deg, #ea580c, #c2410c);
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(234, 88, 12, 0.35);
      }
      .bgs-theme-warm .bgs-checklist-card {
        background: #fff7ed;
        border: 2.5px solid #ea580c;
        box-shadow: 0 4px 16px rgba(234, 88, 12, 0.15);
      }
      .bgs-theme-warm .bgs-checklist-title { color: #9a3412; }
      .bgs-theme-warm .bgs-checklist-item {
        background: #ffffff;
        border: 1.5px solid #fed7aa;
      }
      .bgs-theme-warm .bgs-checklist-item strong { color: #c2410c; }
      .bgs-theme-warm .bgs-checklist-item p { color: #431407; }
      .bgs-theme-warm .bgs-hardware-notice {
        background: #fef9c3;
        border: 1.5px dashed #ca8a04;
        color: #854d0e;
      }

      /* ==========================================================================
         🎨 4. FANTASY 主題 (典雅明亮古羊皮紙公會) ⚔️
         ========================================================================== */
      .bgs-overlay:has(.bgs-theme-fantasy) {
        background: rgba(254, 252, 232, 0.88);
      }
      .bgs-theme-fantasy {
        background: #ffffff;
        border: 3px solid #d97706;
        border-radius: 22px;
        box-shadow: 0 25px 60px rgba(217, 119, 6, 0.22), 0 4px 16px rgba(0,0,0,0.06);
        color: #451a03;
      }
      .bgs-theme-fantasy .bgs-title { color: #b45309; text-shadow: none; }
      .bgs-theme-fantasy .bgs-subtitle { color: #92400e; }
      .bgs-theme-fantasy .bgs-label { color: #78350f; }
      .bgs-theme-fantasy .bgs-input, .bgs-theme-fantasy .bgs-select {
        background: #fefce8;
        border: 2px solid #fde047;
        color: #451a03;
      }
      .bgs-theme-fantasy .bgs-input::placeholder { color: #ca8a04; }
      .bgs-theme-fantasy .bgs-input:focus, .bgs-theme-fantasy .bgs-select:focus {
        border-color: #d97706;
        background: #ffffff;
        box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.25);
      }
      .bgs-theme-fantasy .bgs-theme-tag {
        background: #fef9c3;
        border: 1.5px solid #d97706;
        color: #78350f;
      }
      .bgs-theme-fantasy .bgs-unit-badge {
        background: #fefce8;
        border: 2px solid #d97706;
        color: #78350f;
      }
      .bgs-theme-fantasy .bgs-contract-box {
        background: #fef3c7;
        border: 2px dashed #b45309;
      }
      .bgs-theme-fantasy .bgs-contract-title { color: #78350f; }
      .bgs-theme-fantasy .bgs-contract-item { color: #451a03; }
      .bgs-theme-fantasy .bgs-btn-primary {
        background: linear-gradient(135deg, #d97706, #b45309);
        color: #ffffff;
        box-shadow: 0 6px 20px rgba(180, 83, 9, 0.35);
      }
      .bgs-theme-fantasy .bgs-btn-primary:hover {
        background: linear-gradient(135deg, #b45309, #78350f);
      }
      .bgs-theme-fantasy .bgs-badge-success {
        background: #fefce8;
        border: 2.5px solid #d97706;
        color: #78350f;
        box-shadow: 0 4px 16px rgba(217, 119, 6, 0.2);
      }
      .bgs-theme-fantasy .bgs-btn-stage2-extra {
        background: linear-gradient(135deg, #d97706, #b45309);
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(217, 119, 6, 0.35);
      }
      .bgs-theme-fantasy .bgs-btn-stage2-return {
        background: linear-gradient(135deg, #78350f, #451a03);
        color: #ffffff;
        box-shadow: 0 4px 14px rgba(120, 53, 15, 0.35);
      }
      .bgs-theme-fantasy .bgs-checklist-card {
        background: #fefce8;
        border: 2.5px solid #d97706;
        box-shadow: 0 4px 16px rgba(217, 119, 6, 0.15);
      }
      .bgs-theme-fantasy .bgs-checklist-title { color: #78350f; }
      .bgs-theme-fantasy .bgs-checklist-item {
        background: #ffffff;
        border: 1.5px solid #fef08a;
      }
      .bgs-theme-fantasy .bgs-checklist-item strong { color: #92400e; }
      .bgs-theme-fantasy .bgs-checklist-item p { color: #451a03; }
      .bgs-theme-fantasy .bgs-hardware-notice {
        background: #fef9c3;
        border: 1.5px dashed #d97706;
        color: #78350f;
      }

      /* ==========================================================================
         🎨 5. SCIFI 主題 (清透冰川科技白 · 明亮高對比版) 🚀
         ========================================================================== */
      .bgs-overlay:has(.bgs-theme-scifi) {
        background: rgba(15, 23, 42, 0.72);
      }
      .bgs-theme-scifi {
        background: #ffffff;
        border: 2.5px solid #0284c7;
        border-radius: 24px;
        box-shadow: 0 20px 45px -10px rgba(2, 132, 199, 0.22), 0 0 0 1px rgba(2, 132, 199, 0.08);
        color: #0f172a;
      }
      .bgs-theme-scifi .bgs-title { color: #0369a1; text-shadow: none; font-weight: 900; }
      .bgs-theme-scifi .bgs-subtitle { color: #64748b; font-weight: 600; }
      .bgs-theme-scifi .bgs-label { color: #0f172a; font-weight: 700; }
      .bgs-theme-scifi .bgs-input, .bgs-theme-scifi .bgs-select {
        background: #f8fafc;
        border: 1.5px solid #cbd5e1;
        color: #0f172a;
        font-weight: 600;
      }
      .bgs-theme-scifi .bgs-input:focus, .bgs-theme-scifi .bgs-select:focus {
        border-color: #0284c7;
        background: #ffffff;
        box-shadow: 0 0 10px rgba(2, 132, 199, 0.3);
      }
      .bgs-theme-scifi .bgs-theme-tag {
        background: #e0f2fe;
        border: 1px solid #0284c7;
        color: #0369a1;
        font-weight: 800;
      }
      .bgs-theme-scifi .bgs-unit-badge {
        background: #f0f9ff;
        border: 1.5px solid #0284c7;
        color: #0369a1;
        font-weight: 800;
      }
      .bgs-theme-scifi .bgs-contract-box {
        background: #fef2f2;
        border: 1.5px dashed #ef4444;
      }
      .bgs-theme-scifi .bgs-contract-title { color: #b91c1c; font-weight: 800; }
      .bgs-theme-scifi .bgs-contract-item { color: #991b1b; }
      .bgs-theme-scifi .bgs-btn-primary {
        background: linear-gradient(135deg, #0284c7, #0369a1);
        border: none;
        color: white;
        box-shadow: 0 4px 14px rgba(2, 132, 199, 0.32);
      }
      .bgs-theme-scifi .bgs-btn-primary:hover {
        background: linear-gradient(135deg, #0369a1, #075985);
      }
      .bgs-theme-scifi .bgs-badge-success {
        background: #f0fdf4;
        border: 2px solid #0284c7;
        color: #0369a1;
      }
      .bgs-theme-scifi .bgs-btn-stage2-extra {
        background: linear-gradient(135deg, #0d9488, #0f766e);
        border: none;
        color: white;
        box-shadow: 0 4px 14px rgba(13, 148, 136, 0.3);
      }
      .bgs-theme-scifi .bgs-btn-stage2-return {
        background: linear-gradient(135deg, #334155, #1e293b);
        border: none;
        color: white;
        box-shadow: 0 4px 14px rgba(51, 65, 85, 0.3);
      }
      .bgs-theme-scifi .bgs-checklist-card {
        background: #f0f9ff;
        border: 2px solid #bae6fd;
      }
      .bgs-theme-scifi .bgs-checklist-title { color: #0369a1; }
      .bgs-theme-scifi .bgs-checklist-item {
        background: #ffffff;
        border: 1px solid #bae6fd;
      }
      .bgs-theme-scifi .bgs-checklist-item strong { color: #0369a1; }
      .bgs-theme-scifi .bgs-checklist-item p { color: #0f172a; }
      .bgs-theme-scifi .bgs-hardware-notice {
        background: #fff7ed;
        border: 1.5px dashed #ea580c;
        color: #9a3412;
      }
    `;
    document.head.appendChild(style);
  }

  function initExitGuard() {
    if (exitGuardEnabled) return;
    exitGuardEnabled = true;

    window.addEventListener('beforeunload', function (e) {
      if (isGameActive && !isScoreSubmitted) {
        e.preventDefault();
        e.returnValue = '⚠️ 關卡尚未完成！離開將遺失目前挑戰進度，確定要離開嗎？';
        return e.returnValue;
      }
    });

    try {
      history.pushState(null, '', location.href);
      window.addEventListener('popstate', function () {
        if (isGameActive && !isScoreSubmitted) {
          const leave = confirm('⚠️ 關卡尚未完成！離開將遺失目前挑戰進度，確定要離開遊戲嗎？');
          if (!leave) history.pushState(null, '', location.href);
        }
      });
    } catch (_) {}
  }

  function disableExitGuard() {
    isGameActive = false;
    isScoreSubmitted = true;
  }

  // 同步學生資料至全域與 DOM 元素
  function syncStudentToDom(student) {
    if (!student) return;
    const clsIds = ['user-class', 'inputClass', 'p-class', 'studentClass', 'class-select'];
    const seatIds = ['user-seat', 'inputSeat', 'p-seat', 'studentSeat', 'seat-select'];
    const nameIds = ['user-name', 'inputName', 'p-name', 'studentName', 'name-input', 'inputStudentName'];

    clsIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = student.class;
    });
    seatIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = student.seat;
    });
    nameIds.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = student.name;
    });

    window.playerProfile = { cls: student.class, seat: student.seat, name: student.name };
    window.studentProfile = { className: student.class, seat: student.seat, name: student.name };
    window.currentStudent = student;

    // ⭐ 題庫單元雙向同步至底層遊戲
    if (student.unit && student.unit !== 'FAST_DEFAULT') {
      const unitSelects = [
        document.getElementById('selectUnit'),
        document.getElementById('unitSelect'),
        document.getElementById('modal-unit-select'),
        document.getElementById('unit-select')
      ];
      unitSelects.forEach(sel => {
        if (!sel) return;
        let matched = false;
        for (let i = 0; i < sel.options.length; i++) {
          if (sel.options[i].value === student.unit || (student.unit && sel.options[i].value.includes(student.unit))) {
            sel.selectedIndex = i;
            matched = true;
            break;
          }
        }
        if (!matched && student.unitTitle) {
          for (let i = 0; i < sel.options.length; i++) {
            if (sel.options[i].text.includes(student.unitTitle) || student.unitTitle.includes(sel.options[i].text)) {
              sel.selectedIndex = i;
              matched = true;
              break;
            }
          }
        }
        try {
          sel.dispatchEvent(new Event('change', { bubbles: true }));
        } catch (_) {}
      });
    }
  }

  
  // 🔹 內部工具：題庫標題智慧淨化（去除檔案路徑、版本前綴、重複 ID 與副檔名）
  function cleanUnitTitle(raw) {
    if (!raw) return '精選課堂生物題庫';
    let str = decodeURIComponent(String(raw)).trim();
    
    // 移除外部包裹與派卷鎖定標註
    str = str.replace(/[\(（]\s*派卷鎖定\s*[\)）]/g, '').trim();
    str = str.replace(/^課堂指定單元\s*[:：]?\s*/, '').trim();
    if (str.startsWith('(') && str.endsWith(')')) str = str.slice(1, -1).trim();
    if (str.startsWith('（') && str.endsWith('）')) str = str.slice(1, -1).trim();

    // 如果包含 ' - '，通常前面是重複的英文代碼，直接取後半段 (例如 'BIO01_2-3物質進出細胞的方式 - [7上] 2-3 物質進出細胞的方式' ➔ '[7上] 2-3 物質進出細胞的方式')
    if (str.includes(' - ')) {
      const parts = str.split(' - ');
      str = parts[parts.length - 1].trim();
    }
    
    // 移除目錄路徑 (如 '翰林版/bio01/' 或 'bio01/')
    str = str.replace(/^.*[\\\/]/, '');
    
    // 移除副檔名 .json 與前後殘留括號
    str = str.replace(/\.json$/i, '').trim();
    str = str.replace(/^[\(（]/, '').replace(/[\)）]$/, '').trim();
    
    // 移除版本字樣 (翰林版、康軒版、南一版等)
    str = str.replace(/^(翰林版|康軒版|南一版|翰林|康軒|南一)[_\s-]*/i, '');
    
    // 移除英數字開頭內部編號 (如 bio01_、BIO02_ 等)
    str = str.replace(/^[a-zA-Z]+[0-9]*[_\s-]+/, '');

    return str || '精選課堂生物題庫';
  }
  window.cleanUnitTitle = cleanUnitTitle;

  // 自動解析學生資訊輔助函式
  function resolveStudentProfile(options) {
    options = options || {};
    let cls = options.class || options.initialClass || options.cls || '';
    let seat = options.seat || options.initialSeat || options.seatOrGroup || '';
    let name = options.name || options.initialName || options.nameOrMembers || '';

    if (!cls && currentStudent.class) cls = currentStudent.class;
    if (!seat && currentStudent.seat) seat = currentStudent.seat;
    if (!name && currentStudent.name) name = currentStudent.name;

    // 檢查全域變數
    if (!cls && window.playerProfile && window.playerProfile.cls) cls = window.playerProfile.cls;
    if (!seat && window.playerProfile && window.playerProfile.seat) seat = window.playerProfile.seat;
    if (!name && window.playerProfile && window.playerProfile.name) name = window.playerProfile.name;

    if (!cls && window.studentProfile && window.studentProfile.className) cls = window.studentProfile.className;
    if (!seat && window.studentProfile && window.studentProfile.seat) seat = window.studentProfile.seat;
    if (!name && window.studentProfile && window.studentProfile.name) name = window.studentProfile.name;

    // 檢查 DOM
    if (!cls) {
      const clsEl = document.getElementById('user-class') || document.getElementById('inputClass') || document.getElementById('class-select') || document.getElementById('studentClass');
      if (clsEl && clsEl.value) cls = clsEl.value;
    }
    if (!seat) {
      const seatEl = document.getElementById('user-seat') || document.getElementById('inputSeat') || document.getElementById('seat-select') || document.getElementById('studentSeat');
      if (seatEl && seatEl.value) seat = seatEl.value;
    }
    if (!name) {
      const nameEl = document.getElementById('user-name') || document.getElementById('inputName') || document.getElementById('name-input') || document.getElementById('studentName');
      if (nameEl && nameEl.value) name = nameEl.value;
    }

    // 檢查 Storage
    if (!cls || !seat || !name) {
      const cached = sessionStorage.getItem('bgs_authed_student') || sessionStorage.getItem('bgs_active_session') || localStorage.getItem('bio_student_profile');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (!cls) cls = parsed.class || parsed.className || parsed.cls || '';
          if (!seat) seat = parsed.seat || '';
          if (!name) name = parsed.name || '';
        } catch (_) {}
      }
    }

    // 智慧拆分 5 碼組合 (例: 70105 -> 701 班級 與 05 座號)
    if (seat) {
      const pureDigits = String(seat).replace(/[^\d]/g, '');
      if (pureDigits.length === 5 && pureDigits.startsWith('7')) {
        if (!cls || cls === '701') cls = pureDigits.substring(0, 3);
        seat = pureDigits.substring(3);
      }
    }

    // 純化班級與座號 (支援 701~710 與 七甲、七乙、七丙)
    if (cls) {
      const clsStr = String(cls).trim().replace(/班$/, '');
      const matchedSpecial = clsStr.match(/^(?:7|七)([甲乙丙])$/);
      if (matchedSpecial) {
        cls = '七' + matchedSpecial[1];
      } else {
        cls = clsStr.replace(/[^\d]/g, '');
      }
    }
    if (seat) {
      seat = String(seat).replace(/[^\d]/g, '');
      if (seat.length === 1) seat = '0' + seat;
    }
    if (name) name = String(name).trim();

    return {
      class: cls || '701',
      seat: seat || '01',
      name: name || ''
    };
  }

  function renderTeacherPreviewBanner() {
    if (document.getElementById('bgsTeacherPreviewBanner')) return;
    const banner = document.createElement('div');
    banner.id = 'bgsTeacherPreviewBanner';
    banner.style.cssText = [
      'position:fixed',
      'top:10px',
      'right:10px',
      'z-index:99990',
      'display:inline-flex',
      'align-items:center',
      'gap:8px',
      'padding:6px 12px',
      'border-radius:999px',
      'background:#fef3c7',
      'border:1.5px solid #f59e0b',
      'color:#92400e',
      'font-size:12px',
      'font-weight:800',
      'box-shadow:0 4px 12px rgba(245,158,11,0.25)',
      'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft JhengHei",sans-serif',
      'max-width:calc(100vw - 20px)'
    ].join(';');
    const text = document.createElement('span');
    text.textContent = '👩‍🏫 教師預覽模式（免登入・不登錄成績）';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', '隱藏教師預覽提示');
    closeBtn.textContent = '×';
    closeBtn.style.cssText = 'border:none;background:transparent;color:#92400e;font-size:16px;font-weight:900;line-height:1;cursor:pointer;padding:0 2px;';
    closeBtn.addEventListener('click', () => banner.remove());
    banner.append(text, closeBtn);
    if (document.body) {
      document.body.appendChild(banner);
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        if (!document.getElementById('bgsTeacherPreviewBanner')) document.body.appendChild(banner);
      }, { once: true });
    }
  }

  function launchTeacherPreview(options) {
    options = options || {};
    injectSuiteStyles();
    renderTeacherPreviewBanner();

    const urlUnit = dispatchParams.get('unit') || dispatchParams.get('file') || '';
    currentStudent = {
      class: '701',
      seat: '01',
      name: '教師預覽',
      unit: urlUnit || 'FAST_DEFAULT',
      unitTitle: urlUnit ? cleanUnitTitle(urlUnit) : '專屬任務',
      timestamp: Date.now(),
      inProgress: true,
      isTeacherPreview: true
    };

    if (teacherPreviewLaunched) return;
    teacherPreviewLaunched = true;

    const runLaunch = () => {
      sessionStorage.setItem('bgs_active_session', JSON.stringify(currentStudent));
      sessionStorage.setItem('bgs_authed_student', JSON.stringify(currentStudent));
      syncStudentToDom(currentStudent);
      isGameActive = true;
      isScoreSubmitted = false;

      window.dispatchEvent(new CustomEvent('biogame:start', { detail: currentStudent }));

      if (typeof options.onStart === 'function') {
        options.onStart(currentStudent);
      }
    };

    if (document.readyState === 'complete') {
      setTimeout(runLaunch, 80);
    } else {
      window.addEventListener('load', () => setTimeout(runLaunch, 120), { once: true });
    }
  }

  function renderTeacherPreviewResult(options) {
    options = options || {};
    const theme = resolveTheme(options);
    const overlay = document.createElement('div');
    overlay.className = 'bgs-overlay bgs-overlay-' + theme.id;
    overlay.id = 'resultModal';

    const score = options.score !== undefined ? options.score : 100;
    const scoreDisplay = options.scoreDisplay || `${score} 分`;
    const duration = options.duration || '--:--';
    const accuracyHtml = options.accuracy
      ? `<div style="font-size:0.82rem; color:#64748b; font-weight:600; margin-top:2px;">🎯 正確率：${options.accuracy}</div>`
      : '';

    overlay.innerHTML = `
      <div class="bgs-card bgs-theme-${theme.id}" id="bgsResultCard">
        <div style="text-align:center; margin-bottom:8px;">
          <span class="bgs-theme-tag" style="display:inline-flex; align-items:center; gap:6px; font-size:0.75rem; font-weight:800; padding:4px 12px; border-radius:999px;">
            ${theme.icon} ${theme.name}
          </span>
        </div>
        <h2 class="bgs-title">${theme.settleTitle}</h2>
        <p class="bgs-subtitle">${options.gameTitle || '課堂生物挑戰'}</p>

        <div style="background:${theme.badgeBg}; border:1.5px solid ${theme.cardBorder}; border-radius:14px; padding:12px; text-align:center; margin-bottom:14px;">
          <div style="font-size:0.85rem; color:#475569; font-weight:700;">👩‍🏫 教師預覽試玩</div>
          <div style="font-size:1.9rem; font-weight:900; color:${theme.accentColor}; margin:4px 0;">
            ${scoreDisplay}
          </div>
          <div style="font-size:0.82rem; color:#64748b; font-weight:600;">⏱️ 耗時：${duration}</div>
          ${accuracyHtml}
        </div>

        <div style="background:#fef3c7; border:1.5px solid #f59e0b; color:#92400e; border-radius:12px; padding:10px 12px; font-size:0.88rem; font-weight:700; text-align:center; margin-bottom:14px; line-height:1.5;">
          👩‍🏫 教師預覽模式（本次試玩不登錄成績，未上傳至 Google 試算表）
        </div>

        <button type="button" class="bgs-btn bgs-btn-primary" id="bgsBtnPreviewRetry">🔄 再試玩一次</button>
        <button type="button" class="bgs-btn bgs-btn-subtle" id="bgsBtnPreviewClose">👀 查看畫面</button>
      </div>
    `;

    document.body.appendChild(overlay);
    isScoreSubmitted = true;

    overlay.querySelector('#bgsBtnPreviewRetry').addEventListener('click', () => {
      overlay.remove();
      if (typeof options.onRetry === 'function') {
        options.onRetry();
      } else if (typeof options.onBonusChallenge === 'function') {
        options.onBonusChallenge();
      } else {
        window.location.reload();
      }
    });

    overlay.querySelector('#bgsBtnPreviewClose').addEventListener('click', () => {
      overlay.remove();
    });
  }

  // 2. 開局登入視窗 (一、開局登入介面絕對統一 · 依主題換裝)
  function showLogin(options) {
    options = options || {};
    if (isTeacherPreview) {
      launchTeacherPreview(options);
      return;
    }
    injectSuiteStyles();
    initExitGuard();

    if (tabletSession && !tabletVerified) {
      verifyTablet(options, () => showLogin(options));
      return;
    }
    if (!currentStudent.name && tabletSession) {
      currentStudent = { ...tabletSession.student };
      if (tabletSession.pageId !== pageId || tabletSession.dispatchUnit !== dispatchUnit) {
        currentStudent.unit = '';
        currentStudent.unitTitle = '';
      }
    }

    const theme = resolveTheme(options);
    const params = new URLSearchParams(window.location.search);
    const urlUnit = params.get('unit') || params.get('file');
    const isDispatch = !!urlUnit;

    const hrefStr = (typeof location !== 'undefined' && location.href) ? location.href.toLowerCase() : '';
    const pathStr = (typeof location !== 'undefined' && location.pathname) ? location.pathname.toLowerCase() : '';
    const docTitle = (typeof document !== 'undefined' && document.title) ? document.title.toLowerCase() : '';
    const gTitle = (options && options.gameTitle ? options.gameTitle : '').toLowerCase();

    // 大廳二或獨立專案嚴格檢測 (含本機與 GitHub Pages 網址)
    // ⭐ 動態讀取底層現有單元選單，若無則提供真實單元與秒開快問快答
    let unitOptionsHtml = '';
    const existingUnitSelect = document.getElementById('selectUnit') || 
                               document.getElementById('unitSelect') || 
                               document.getElementById('modal-unit-select') || 
                               document.getElementById('unit-select');

    if (existingUnitSelect && existingUnitSelect.options.length > 1) {
      unitOptionsHtml += '<option value="FAST_DEFAULT">🎯 課堂快問快答 (內建精選題庫 · 快速測試秒開)</option>';
      for (let i = 0; i < existingUnitSelect.options.length; i++) {
        const opt = existingUnitSelect.options[i];
        if (opt.value && opt.value !== 'FAST_DEFAULT') {
          unitOptionsHtml += `<option value="${opt.value}">${cleanUnitTitle(opt.text)}</option>`;
        }
      }
    } else {
      unitOptionsHtml = `
        <option value="FAST_DEFAULT" selected>🎯 課堂快問快答 (內建精選題庫 · 快速測試秒開)</option>
        <option value="翰林版/bio01/bio01_1-1生命現象.json">[7上] 1-1 生命現象</option>
        <option value="翰林版/bio01/bio01_1-2科學方法.json">[7上] 1-2 科學方法</option>
        <option value="翰林版/bio01/bio01_1-3實驗室與顯微鏡使用.json">[7上] 1-3 顯微鏡使用</option>
        <option value="翰林版/bio01/bio01_2-1細胞學說與細胞型態.json">[7上] 2-1 細胞學說</option>
        <option value="翰林版/bio01/bio01_2-2細胞構造.json">[7上] 2-2 細胞構造</option>
        <option value="翰林版/bio01/bio01_2-3物質進出細胞的方式.json">[7上] 2-3 物質進出細胞</option>
        <option value="翰林版/bio01/bio01_3-1食物中的養分.json">[7上] 3-1 食物中的養分</option>
        <option value="翰林版/bio01/bio01_3-2酵素.json">[7上] 3-2 酵素作用</option>
        <option value="翰林版/bio01/bio01_4-1人體血液與心臟循環.json">[7上] 4-1 人體血液循環</option>
        <option value="翰林版/bio01/bio01_5-1神經系統.json">[7上] 5-1 神經系統與反射</option>
        <option value="翰林版/bio01/bio01_6-1恆定性與體溫.json">[7上] 6-1 體溫與恆定性</option>
      `;
    }

    const isStandalone = !!(options.isStandalone || options.fixedUnit ||
      hrefStr.includes('bio-standalone-games') ||
      hrefStr.includes('bio-digestive-game') ||
      hrefStr.includes('bio-five-kingdoms-game') ||
      hrefStr.includes('boba-reaction-game') ||
      pathStr.includes('digestive') ||
      pathStr.includes('five-kingdoms') ||
      pathStr.includes('boba') ||
      docTitle.includes('消化') ||
      docTitle.includes('五界') ||
      docTitle.includes('珍奶') ||
      gTitle.includes('消化') || gTitle.includes('五界') || gTitle.includes('珍奶'));

    let standaloneUnitName = options.unitTitle || '';
    if (isStandalone && !standaloneUnitName) {
      if (docTitle.includes('消化') || hrefStr.includes('digestive') || gTitle.includes('消化')) {
        standaloneUnitName = '專屬任務：人體消化系統冒險';
      } else if (docTitle.includes('五界') || hrefStr.includes('five-kingdoms') || hrefStr.includes('kingdom') || gTitle.includes('五界')) {
        standaloneUnitName = '專屬任務：五界生物分類研究';
      } else if (docTitle.includes('珍奶') || hrefStr.includes('boba') || gTitle.includes('珍奶')) {
        standaloneUnitName = '專屬任務：神經刺激與反應時間實驗';
      } else {
        standaloneUnitName = '專屬任務：課堂生物探索';
      }
    }

    const cleanDispatched = isDispatch ? cleanUnitTitle(urlUnit) : '';
    const unitTitle = isStandalone ? standaloneUnitName : (options.unitTitle ? cleanUnitTitle(options.unitTitle) : (isDispatch ? cleanDispatched : '[7上] 1-1 生命現象'));

    // 移除已存在的登入浮窗 (防重複)
    const existing = document.getElementById('bgsLoginOverlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'bgs-overlay bgs-overlay-' + theme.id;
    overlay.id = 'bgsLoginOverlay';

    const savedClass = storageClass(localStorage.getItem(LAST_CLASS_KEY)) || '701';
    const classOpts = DEFAULT_CLASSES.map(c => {
      return `<option value="${c}" ${c === savedClass ? 'selected' : ''}>${displayClass(c)}</option>`;
    }).join('');

    const seatOpts = Array.from({ length: 35 }, (_, i) => {
      const s = String(i + 1).padStart(2, '0');
      return `<option value="${s}">${s}</option>`;
    }).join('');

    overlay.innerHTML = `
      <div class="bgs-card bgs-theme-${theme.id}">
        <div style="text-align:center; margin-bottom:8px;">
          <span class="bgs-theme-tag" style="display:inline-flex; align-items:center; gap:6px; font-size:0.75rem; font-weight:800; padding:4px 12px; border-radius:999px;">
            ${theme.icon} ${theme.name}
          </span>
        </div>
        <h2 class="bgs-title">${theme.icon} ${options.gameTitle || '課堂生物挑戰'}</h2>
        <p class="bgs-subtitle">${theme.subtitle}</p>

        <div class="bgs-row">
          <div class="bgs-form-group">
            <label class="bgs-label">班級</label>
            <select class="bgs-select" id="bgsClassSelect">${classOpts}</select>
          </div>
          <div class="bgs-form-group">
            <label class="bgs-label">座號</label>
            <select class="bgs-select" id="bgsSeatSelect">${seatOpts}</select>
          </div>
        </div>

        <div class="bgs-form-group">
          <label class="bgs-label" for="bgsNameInput">* 姓名 <strong class="bgs-name-warning">（⚠️ 填寫錯誤將酌扣成績）</strong></label>
          <input type="text" class="bgs-input" id="bgsNameInput" placeholder="請填寫真實姓名（如：陳小美）" maxlength="10" autocomplete="off" required />
          <div id="bgsNameHint" style="font-size:0.78rem; margin-top:5px; color:#94a3b8; display:none; transition:all 0.2s ease;"></div>
        </div>

        ${isStandalone ? `
          <div class="bgs-form-group">
            <label class="bgs-label">挑戰主題</label>
            <div class="bgs-unit-badge">
              <span>🎯</span>
              <span>${standaloneUnitName}</span>
            </div>
          </div>
        ` : (options.hideUnit ? '' : (isDispatch ? `
          <div class="bgs-form-group">
            <label class="bgs-label">挑戰單元 (老師派卷指定)</label>
            <div class="bgs-unit-badge">
              <span>🎯</span>
              <span>${cleanUnitTitle(unitTitle)} (派卷鎖定)</span>
            </div>
          </div>
        ` : `
          <div class="bgs-form-group">
            <label class="bgs-label">選擇複習單元</label>
            <select class="bgs-select" id="bgsUnitSelect">
              ${unitOptionsHtml}
            </select>
          </div>
        `))}

        <button type="button" class="bgs-btn bgs-btn-primary" id="bgsBtnNext">${theme.loginBtnText || '下一步：核對身分與公約 ➜'}</button>
      </div>
    `;

    document.body.appendChild(overlay);

    const btnNext = overlay.querySelector('#bgsBtnNext');
    const classSel = overlay.querySelector('#bgsClassSelect');
    const seatSel = overlay.querySelector('#bgsSeatSelect');
    const nameInp = overlay.querySelector('#bgsNameInput');
    const nameHint = overlay.querySelector('#bgsNameHint');
    bindIdentityDraft(classSel, seatSel, nameInp);
    const unitSel = overlay.querySelector('#bgsUnitSelect');
    unitSel?.addEventListener('change', () => {
      if (!tabletSession) return;
      saveTablet({
        ...tabletSession.student,
        unit: unitSel.value,
        unitTitle: unitSel.selectedOptions[0]?.text
      }, tabletSession.result);
    });
    if (unitSel && Array.from(unitSel.options).some(option => option.value === currentStudent.unit)) {
      unitSel.value = currentStudent.unit;
    }
    if (tabletSession?.result) {
      setNextStudentShortcut(true, theme, tabletSession.result.group);
      const status = document.createElement('p');
      status.className = 'bgs-subtitle';
      status.textContent = tabletSession.result.synced
        ? '上次成績已登錄試算表。'
        : '上次成績仍暫存於本機，試算表尚未確認收件。';
      overlay.querySelector('.bgs-card').append(status, createNextStudentButton(tabletSession.result.group));
    }

    // 記憶前次輸入資料 (方便返回修改時免重打)
    if (currentStudent && currentStudent.name) {
      nameInp.value = currentStudent.name;
    }
    if (currentStudent && currentStudent.class) {
      classSel.value = currentStudent.class;
    }
    if (currentStudent && currentStudent.seat) {
      seatSel.value = currentStudent.seat;
    }

    function updateValidationState() {
      const raw = nameInp.value.trim();
      const isValid = checkValidName(raw.replace(/\s+/g, ''));

      if (isValid) {
        btnNext.disabled = false;
        btnNext.style.opacity = '1';
        btnNext.style.cursor = 'pointer';
        btnNext.style.filter = 'none';
        btnNext.textContent = theme.loginBtnText || '下一步：核對身分與公約 ➜';
        nameInp.style.borderColor = '#22c55e';
        nameInp.style.boxShadow = '0 0 0 3px rgba(34, 197, 94, 0.2)';
        if (nameHint) {
          nameHint.style.display = 'block';
          nameHint.style.color = '#16a34a';
          nameHint.textContent = '✅ 姓名格式正確！';
        }
      } else {
        btnNext.disabled = true;
        btnNext.style.opacity = '0.5';
        btnNext.style.cursor = 'not-allowed';
        btnNext.style.filter = 'grayscale(80%)';
        btnNext.textContent = '🔒 請填妥中文姓名以解鎖 ➜';
        nameInp.style.borderColor = raw.length > 0 ? '#f59e0b' : '';
        nameInp.style.boxShadow = 'none';
        if (nameHint) {
          if (raw.length === 0) {
            nameHint.style.display = 'none';
            nameHint.textContent = '';
          } else {
            nameHint.style.display = 'block';
            if (raw.length === 1) {
              nameHint.style.color = '#f59e0b';
              nameHint.textContent = '⚠️ 姓名至少需 2 個中文字 (例如：陳立)';
            } else if (/[a-zA-Z0-9]/.test(raw)) {
              nameHint.style.color = '#ef4444';
              nameHint.textContent = '🛑 禁止填寫英數字代碼或暱稱，請填中文全名';
            } else if (/(.)\1{2,}/.test(raw)) {
              nameHint.style.color = '#ef4444';
              nameHint.textContent = '🛑 請填寫真實姓名，勿填寫重複字玩笑話';
            } else {
              nameHint.style.color = '#f59e0b';
              nameHint.textContent = '⚠️ 請輸入 2～5 字繁體中文真實本名';
            }
          }
        }
      }
      return isValid;
    }

    nameInp.addEventListener('input', updateValidationState);
    nameInp.addEventListener('change', updateValidationState);
    nameInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!btnNext.disabled) btnNext.click();
      }
    });

    // 初始化檢驗狀態
    updateValidationState();
    nameInp.focus();

    btnNext.addEventListener('click', (e) => {
      const cls = classSel.value;
      const seat = seatSel.value;
      const name = nameInp.value.trim().replace(/\s+/g, '');

      if (!checkValidName(name)) {
        e.preventDefault();
        nameInp.focus();
        updateValidationState();
        return; // 零彈窗！按鈕不動作
      }

      const chosenUnit = isStandalone ? 'standalone_fixed' : (isDispatch ? urlUnit : (overlay.querySelector('#bgsUnitSelect')?.value || 'FAST_DEFAULT'));
      const chosenUnitTitle = isStandalone ? standaloneUnitName : (isDispatch ? unitTitle : (overlay.querySelector('#bgsUnitSelect')?.selectedOptions[0]?.text || unitTitle));

      currentStudent = {
        class: cls,
        seat: seat,
        name: name,
        unit: chosenUnit,
        unitTitle: chosenUnitTitle,
        timestamp: Date.now(),
        inProgress: true
      };

      localStorage.setItem(LAST_CLASS_KEY, cls);
      tabletVerified = true;
      saveTablet(currentStudent, tabletSession?.result);

      overlay.remove();
      showConfirmModal(options);
    });
  }

  // 3. 二次核對＋誠信公約 (依主題換裝)
  function showConfirmModal(options) {
    const theme = resolveTheme(options);
    const overlay = document.createElement('div');
    overlay.className = 'bgs-overlay bgs-overlay-' + theme.id;
    overlay.id = 'bgsConfirmOverlay';

    overlay.innerHTML = `
      <div class="bgs-card bgs-theme-${theme.id}">
        <div style="text-align:center; margin-bottom:8px;">
          <span class="bgs-theme-tag" style="display:inline-flex; align-items:center; gap:6px; font-size:0.75rem; font-weight:800; padding:4px 12px; border-radius:999px;">
            ${theme.icon} ${theme.name}
          </span>
        </div>
        <h2 class="bgs-title">👤 請核對挑戰身分</h2>
        <p class="bgs-subtitle">${theme.confirmSubtitle}</p>

        <div style="background:${theme.badgeBg}; border:2px solid ${theme.cardBorder}; border-radius:16px; padding:14px; text-align:center; margin-bottom:14px; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="font-size:0.82rem; color:#64748b; font-weight:700; letter-spacing:1px;">課堂身分確認</div>
          <div style="font-size:1.35rem; font-weight:900; color:${theme.accentColor}; margin:4px 0;">
            ${currentStudent.class} 班　${currentStudent.seat} 號
          </div>
          <div style="margin:8px 0; padding:6px 16px; background:rgba(255,255,255,0.9); border-radius:12px; border:1.5px dashed ${theme.cardBorder}; display:inline-block;">
            <span style="font-size:0.88rem; color:#64748b; font-weight:700;">學生姓名：</span>
            <span style="font-size:1.6rem; font-weight:900; color:#0f172a; letter-spacing:3px;">${currentStudent.name}</span>
          </div>
          <div style="font-size:0.75rem; color:#94a3b8; margin-top:2px;">
            ⚠️ 本次成績將以此真實姓名直接登錄點名冊
          </div>
          ${options.hideUnit ? '' : `
            <div style="font-size:0.85rem; font-weight:700; color:${theme.accentColor}; margin-top:6px;">
              📚 挑戰主題：${cleanUnitTitle(currentStudent.unitTitle) || '專屬任務'}
            </div>
          `}
        </div>

        <div class="bgs-contract-box">
          <div class="bgs-contract-title">
            <span>📱</span>
            <span>【課堂載具使用誠信公約】</span>
          </div>
          <div class="bgs-contract-item">⚠️ <strong>挑戰全程請專注於本遊戲！</strong></div>
          <div class="bgs-contract-item">👉 <strong>嚴禁跳出畫面看 YouTube、拍照自拍、或開啟非課堂 App。</strong></div>
          <div class="bgs-contract-item">👉 若發現違規使用載具，本次作答成績將直接不予計分！</div>
        </div>

        <button type="button" class="bgs-btn bgs-btn-primary" id="bgsBtnStart">
          ${theme.startBtnText || '🚀 我已核對身分並遵守公約，開始出擊！'}
        </button>
        <button type="button" class="bgs-btn bgs-btn-subtle" id="bgsBtnBack">
          ↩️ 座號有誤，返回修改
        </button>
      </div>
    `;

    document.body.appendChild(overlay);

    const btnStart = overlay.querySelector('#bgsBtnStart');
    if (btnStart) setTimeout(() => btnStart.focus(), 50);
    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (btnStart) btnStart.click();
      }
    });

    overlay.querySelector('#bgsBtnBack').addEventListener('click', () => {
      overlay.remove();
      showLogin(options);
    });

    overlay.querySelector('#bgsBtnStart').addEventListener('click', () => {
      overlay.remove();
      isGameActive = true;
      isScoreSubmitted = false;
      lastRoundSubmission = undefined;
      saveTablet(currentStudent);
      setNextStudentShortcut(false);
      sessionStorage.setItem('bgs_active_session', JSON.stringify(currentStudent));
      sessionStorage.setItem('bgs_authed_student', JSON.stringify(currentStudent));
      syncStudentToDom(currentStudent);

      // 觸發自定義事件供遊戲接聽
      window.dispatchEvent(new CustomEvent('biogame:start', { detail: currentStudent }));

      if (typeof options.onStart === 'function') {
        options.onStart(currentStudent);
      }
    });
  }

  // 4. 結算畫面三階段流暢體驗（依主題換裝）
  function showResult(options) {
    options = options || {};
    injectSuiteStyles();

    if (pendingSubmission || document.getElementById('identityConfirmModal') ||
        document.getElementById('bgsPromptIdOverlay') || document.getElementById('resultModal')) return;
    if (isTeacherPreview) {
      renderTeacherPreviewResult(options);
      return;
    }
    if (tabletSession && !tabletVerified) {
      verifyTablet(options, () => showResult(options));
      return;
    }

    // 解析學生資訊
    const prof = resolveStudentProfile(options);
    currentStudent.class = prof.class;
    currentStudent.seat = prof.seat;
    currentStudent.name = prof.name;

    // 若姓名仍為空，先彈出身分補填視窗
    if (!DEFAULT_CLASSES.includes(prof.class) || !/^(0[1-9]|[12][0-9]|3[0-5])$/.test(prof.seat) ||
        !checkValidName(prof.name)) {
      promptIdentityBeforeResult(options);
      return;
    }

    confirmSubmissionIdentity(options);
  }

  function confirmSubmissionIdentity(options) {
    identityDialog('identityConfirmModal', resolveTheme(options), '交卷前請再次核對身分', currentStudent, [
      ['✏️ 填錯了，去修正', () => promptIdentityBeforeResult(options)],
      ['✅ 確認無誤，正式交卷', () => {
        tabletVerified = true;
        saveTablet(currentStudent, tabletSession?.result);
        syncStudentToDom(currentStudent);
        renderThreeStageResult(options);
      }]
    ]);
  }

  function createNextStudentButton(group = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bgs-btn bgs-btn-primary';
    button.textContent = group ? '🔄 確認完成，清除並換下一組同學' : '🔄 確認完成，清除並換下一位同學';
    button.addEventListener('click', confirmNextStudent);
    return button;
  }

  // 若開局未抓到姓名的補填彈窗
  function promptIdentityBeforeResult(options) {
    const theme = resolveTheme(options);
    const overlay = document.createElement('dialog');
    overlay.className = 'bgs-overlay bgs-overlay-' + theme.id;
    overlay.id = 'bgsPromptIdOverlay';

    const classOpts = DEFAULT_CLASSES.map(c => {
      return `<option value="${c}" ${c === currentStudent.class ? 'selected' : ''}>${displayClass(c)}</option>`;
    }).join('');

    const seatOpts = Array.from({ length: 35 }, (_, i) => {
      const s = String(i + 1).padStart(2, '0');
      return `<option value="${s}" ${s === currentStudent.seat ? 'selected' : ''}>${s}</option>`;
    }).join('');

    overlay.innerHTML = `
      <div class="bgs-card bgs-theme-${theme.id}">
        <div style="text-align:center; margin-bottom:8px;">
          <span class="bgs-theme-tag" style="display:inline-flex; align-items:center; gap:6px; font-size:0.75rem; font-weight:800; padding:4px 12px; border-radius:999px;">
            ${theme.icon} ${theme.name}
          </span>
        </div>
        <h2 class="bgs-title">🏆 挑戰完成！登記成績</h2>
        <p class="bgs-subtitle">請確認您的班級、座號與真實全名，以登錄試算表</p>

        <div class="bgs-row">
          <div class="bgs-form-group">
            <label class="bgs-label">班級</label>
            <select class="bgs-select" id="bgsQuickClass">${classOpts}</select>
          </div>
          <div class="bgs-form-group">
            <label class="bgs-label">座號</label>
            <select class="bgs-select" id="bgsQuickSeat">${seatOpts}</select>
          </div>
        </div>

        <div class="bgs-form-group">
          <label class="bgs-label" for="bgsQuickName">* 姓名 <strong class="bgs-name-warning">（⚠️ 填寫錯誤將酌扣成績）</strong></label>
          <input type="text" class="bgs-input" id="bgsQuickName" placeholder="請填寫真實姓名（如：陳小美）" maxlength="15" required />
        </div>

        <button type="button" class="bgs-btn bgs-btn-primary" id="bgsQuickConfirm">
          下一步：核對交卷身分 ➔
        </button>
      </div>
    `;

    overlay.addEventListener('cancel', event => event.preventDefault());
    document.body.appendChild(overlay);
    overlay.showModal();

    const nameInp = overlay.querySelector('#bgsQuickName');
    nameInp.value = currentStudent.name;
    overlay.querySelector('#bgsQuickClass').focus();

    nameInp.addEventListener('input', () => nameInp.setCustomValidity(''));
    overlay.querySelector('#bgsQuickConfirm').addEventListener('click', () => {
      const cls = overlay.querySelector('#bgsQuickClass').value;
      const seat = overlay.querySelector('#bgsQuickSeat').value;
      const name = nameInp.value.trim();

      if (!checkValidName(name)) {
        nameInp.setCustomValidity('請輸入 2～5 字中文真實姓名');
        nameInp.reportValidity();
        nameInp.focus();
        return;
      }

      currentStudent.class = cls;
      currentStudent.seat = seat;
      currentStudent.name = name;

      localStorage.setItem(LAST_CLASS_KEY, cls);
      overlay.remove();
      confirmSubmissionIdentity(options);
    });
  }

  // 渲染三階段結算卡片
  function renderThreeStageResult(options) {
    const theme = resolveTheme(options);
    const overlay = document.createElement('dialog');
    overlay.className = 'bgs-overlay bgs-overlay-' + theme.id;
    overlay.id = 'resultModal';
    overlay.addEventListener('cancel', event => event.preventDefault());
    pendingSubmission = true;

    const score = options.score !== undefined ? options.score : 100;
    const scoreDisplay = options.scoreDisplay || `${score} 分`;
    const duration = options.duration || '--:--';
    const gasUrl = options.gasUrl || DEFAULT_GAS_URL;

    overlay.innerHTML = `
      <div class="bgs-card bgs-theme-${theme.id}" id="bgsResultCard">
        <div style="text-align:center; margin-bottom:8px;">
          <span class="bgs-theme-tag" style="display:inline-flex; align-items:center; gap:6px; font-size:0.75rem; font-weight:800; padding:4px 12px; border-radius:999px;">
            ${theme.icon} ${theme.name}
          </span>
        </div>
        <h2 class="bgs-title">${theme.settleTitle}</h2>
        <p class="bgs-subtitle">${options.gameTitle || '課堂生物挑戰'}</p>

        <div style="background:${theme.badgeBg}; border:1.5px solid ${theme.cardBorder}; border-radius:14px; padding:12px; text-align:center; margin-bottom:14px;">
          <div style="font-size:0.85rem; color:#475569; font-weight:700;">
            選手：${displayClass(currentStudent.class)} - ${currentStudent.seat} ${currentStudent.name}
          </div>
          <div style="font-size:1.9rem; font-weight:900; color:${theme.accentColor}; margin:4px 0;">
            ${scoreDisplay}
          </div>
          <div style="font-size:0.82rem; color:#64748b; font-weight:600;">⏱️ 耗時：${duration}</div>
        </div>

        <!-- 階段一：交卷狀態 -->
        <div id="bgsStage1Box">
          <button type="button" class="bgs-btn bgs-btn-locked" id="bgsStatusBtn" disabled>
            📡 成績傳送中，請稍候... (請勿連點)
          </button>
        </div>

        <!-- 🔹 階段二：雙軌選擇 (學霸加碼 vs 提前交卷) 動態展開區 -->
        <div id="bgsStage2Box" style="display:none; animation: bgsFadeDown 0.35s ease;">
          <div style="margin: 16px 0 10px; border-top: 1px dashed rgba(0,0,0,0.12);"></div>
          <div style="font-size:0.85rem; color:#475569; font-weight:700; text-align:center; margin-bottom:8px;">
            請選擇下一步行動：
          </div>
          <button type="button" class="bgs-btn bgs-btn-stage2-extra" id="bgsBtnExtra">
            🚀 🔥 菁英加碼挑戰 10 題 (爭取滿分王者)
          </button>
          <button type="button" class="bgs-btn bgs-btn-primary" id="bgsViewAnswers">👀 查看作答</button>
          <button type="button" class="bgs-btn bgs-btn-stage2-return" id="bgsBtnReturnTablet">
            📱 挑戰完成，準備交回平板充電車 ➔
          </button>
        </div>

        <!-- 🔹 階段三：平板交回 4 大自我檢查守則 (防跑班資安/硬體維護) -->
        <div id="bgsStage3Box" style="display:none; animation: bgsFadeDown 0.35s ease;">
          <div class="bgs-checklist-card">
            <div class="bgs-checklist-title">
              <span>📋</span>
              <span>平板交回充電車前 · 4 大自我檢查守則</span>
            </div>
            
            <div class="bgs-checklist-item">
              <strong>1. ⏰ 關閉個人鬧鐘與計時器</strong>
              <p>請檢查時鐘 App，務必關閉所有自設鬧鐘，嚴禁干擾下一班上課！</p>
            </div>

            <div class="bgs-checklist-item">
              <strong>2. 🖼️ 清理相簿與個人快照</strong>
              <p>嚴禁拍攝自拍、同學照片或下載無關圖片，如有拍攝請立即刪除。</p>
            </div>

            <div class="bgs-checklist-item">
              <strong>3. 🚫 嚴禁開啟非教學 App</strong>
              <p>背景請滑掉所有非課堂網頁與遊戲，保持載具乾淨。</p>
            </div>

            <div class="bgs-checklist-item">
              <strong>4. 🔌 充電座號歸位與插線</strong>
              <p>確認平板【充電孔朝外】，放回對應座號槽，並確實插妥充電線！</p>
            </div>

            <div class="bgs-hardware-notice">
              ⚠️ 請同組組長落實互檢，若發現充電線未插妥將扣組別課堂表現分！
            </div>
          </div>

          <button type="button" class="bgs-btn bgs-btn-primary" id="bgsBtnLockAndReset">
            🔒 我已完成 4 大檢核，安全交機鎖定！
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    overlay.showModal();

    const stage1Box = overlay.querySelector('#bgsStage1Box');
    const stage2Box = overlay.querySelector('#bgsStage2Box');
    const stage3Box = overlay.querySelector('#bgsStage3Box');
    const btnExtra = overlay.querySelector('#bgsBtnExtra');
    if (options.extraLabel) btnExtra.style.display = 'none';
    const btnReturnTablet = overlay.querySelector('#bgsBtnReturnTablet');
    const btnLockAndReset = overlay.querySelector('#bgsBtnLockAndReset');
    const group = options.groupMode ?? dispatchParams.get('mode') === 'group-tablet';
    stage2Box.appendChild(createNextStudentButton(group));
    const viewAnswers = overlay.querySelector('#bgsViewAnswers');
    if (options.extraLabel) viewAnswers.textContent = options.extraLabel;
    viewAnswers.addEventListener('click', () => {
      overlay.remove();
      if (options.extraLabel) options.onRetry?.();
    });

    const chosenGameTitle = options.gameTitle || '課堂生物挑戰';
    const chosenUnitTitle = cleanUnitTitle(currentStudent.unitTitle || currentStudent.unit || chosenGameTitle);

    // 階段一：身分核對完成後送出至 GAS
    const payload = {
      action: 'submitScore',
      class: currentStudent.class,
      className: currentStudent.class,
      seat: currentStudent.seat,
      name: currentStudent.name,
      studentName: currentStudent.name,
      gameTitle: chosenGameTitle,
      gameId: options.gameId || location.pathname.split('/').filter(Boolean).pop() || 'biogame',
      score: score,
      originalScore: score,
      finalScore: score,
      duration: duration,
      accuracy: options.accuracy || '--',
      unit: chosenGameTitle,
      units: chosenGameTitle,
      unitTitle: chosenUnitTitle,
      topic: chosenUnitTitle,
      errorCount: options.errorCount !== undefined ? options.errorCount : 0,
      keywords: options.keywords || '全對無錯題',
      timestamp: new Date().toISOString()
    };

    if (options.requireVerifiedSubmission) {
      Object.assign(payload, {
        gameId: options.gameId || 'blackhole',
        units: currentStudent.unitTitle || currentStudent.unit
      });
    }

    async function submitResult() {
      const controller = new AbortController();
      submissionController = controller;
      const record = tabletSession;
      const fingerprint = JSON.stringify({ ...payload, timestamp: undefined, round: options.submissionId });
      if (lastRoundSubmission?.fingerprint === fingerprint &&
          Date.now() - lastRoundSubmission.time < 10000) {
        completeSubmission(true);
        return;
      }
      const timeout = setTimeout(() => controller.abort(), 8000);
      let synced = false;
      try {
        const response = await fetch(gasUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        if (!response.ok) throw new Error('伺服器未回應');
        const result = await response.json();
        synced = result.status === 'success';
      } catch (_) {
        // 逾時或離線時保留本機成績，不將未經確認的請求顯示為已同步。
      } finally {
        clearTimeout(timeout);
      }
      if (submissionController !== controller || tabletSession !== record ||
          !localStorage.getItem(TABLET_KEY)) return;
      if (synced) lastRoundSubmission = { fingerprint, time: Date.now() };
      completeSubmission(synced);
    }

    function completeSubmission(synced) {
      submissionController = null;
      pendingSubmission = false;
      isScoreSubmitted = true;
      disableExitGuard();
      saveTablet(currentStudent, { synced, payload, group });
      stage1Box.innerHTML = `<div class="bgs-badge-success">${synced
        ? '🎉 ✅ 挑戰紀錄已登錄試算表！'
        : '⚠️ 試算表尚未確認收件，成績已暫存於本機。'}</div>`;
      setNextStudentShortcut(true, theme, group);
      stage2Box.style.display = 'block';
      if (synced) window.dispatchEvent(new CustomEvent('biogame:submitted', { detail: payload }));
    }

    submitResult();

    // 🔹 階段二雙軌按鈕控制
    btnExtra.addEventListener('click', () => {
      overlay.remove();
      isGameActive = true;
      isScoreSubmitted = false;
      lastRoundSubmission = undefined;
      saveTablet(currentStudent);
      setNextStudentShortcut(false);
      initExitGuard();
      if (typeof options.onBonusChallenge === 'function') {
        options.onBonusChallenge();
      } else if (typeof options.onRetry === 'function') {
        options.onRetry();
      } else {
        window.location.reload();
      }
    });

    btnReturnTablet.addEventListener('click', () => {
      // 隱藏階段二，動態展開階段三【平板歸還 4 大檢核】
      stage2Box.style.display = 'none';
      stage3Box.style.display = 'block';
    });

    // 🔹 階段三交機鎖定控制
    btnLockAndReset.addEventListener('click', () => {
      clearTablet();
      setNextStudentShortcut(false);

      // 顯示乾淨鎖定待機畫面
      overlay.innerHTML = `
        <div class="bgs-card bgs-theme-${theme.id}" style="text-align:center; padding:32px 20px;">
          <div style="font-size:3.5rem; margin-bottom:12px;">🔒</div>
          <h2 style="color:${theme.accentColor}; font-size:1.4rem; margin-bottom:8px;">載具已安全鎖定</h2>
          <p style="color:#475569; font-size:0.92rem; line-height:1.6; margin-bottom:20px;">
            上一班挑戰紀錄已安全抹除！<br>
            請依座號將平板放回充電車，<strong>充電口朝外</strong>並插妥充電線。
          </p>
          <button type="button" class="bgs-btn bgs-btn-primary" onclick="location.reload()">
            🔄 下一班解鎖 / 全新開局
          </button>
        </div>
      `;

      // 2.5 秒後自動刷新回乾淨開局
      setTimeout(() => {
        window.location.reload();
      }, 2500);
    });

  }

  // 🚀 自動守門員：在 DOMContentLoaded 時自動檢查是否需要登入
  function triggerAutoLogin() {
    if (isTeacherPreview) {
      renderTeacherPreviewBanner();
      if (!window.__DISABLE_BGS_AUTO_LOGIN__) {
        launchTeacherPreview({});
      }
      return;
    }

    initExitGuard();

    if (window.__DISABLE_BGS_AUTO_LOGIN__) {
      verifyTablet({}, () => {
        if (tabletSession && !currentStudent.name) currentStudent = { ...tabletSession.student };
        if (tabletSession?.result) setNextStudentShortcut(true, resolveTheme({}), tabletSession.result.group);
      });
      return;
    }

    // 取得遊戲標題（優先從 document.title 提取乾淨的遊戲名稱，避開 #pauseOverlay 或其他隱藏層的 h1）
    let cleanTitle = '';
    if (document.title) {
      cleanTitle = document.title.replace(/[【】\[\]]/g, '').split('：')[0].split('|')[0].split('-')[0].trim();
    }
    if (!cleanTitle || cleanTitle.includes('老師講解中')) {
      const h1List = Array.from(document.querySelectorAll('h1'));
      const validH1 = h1List.find(h => !h.closest('#pauseOverlay') && !h.closest('.overlay') && !h.innerText.includes('老師講解中'));
      if (validH1) {
        cleanTitle = validH1.innerText.replace(/[【】\[\]]/g, '').split('：')[0].split('|')[0].split('-')[0].trim();
      }
    }
    if (!cleanTitle || cleanTitle.includes('老師講解中')) {
      cleanTitle = '課堂生物挑戰';
    }

    // 判定是否為大廳二獨立遊戲
    const hrefStr = (typeof location !== 'undefined' && location.href) ? location.href : '';
    const isStandalone = hrefStr.includes('bio-standalone-games') || 
                         hrefStr.includes('bio-digestive-game') ||
                         hrefStr.includes('bio-five-kingdoms-game') ||
                         hrefStr.includes('人體消化') || 
                         hrefStr.includes('五界');

    // 零延遲立即彈出，徹底杜絕舊版元素閃現
    showLogin({
      gameTitle: cleanTitle,
      hideUnit: false,
      onStart: (student) => {
        syncStudentToDom(student);
        isGameActive = true;

        // 1. 優先呼叫遊戲標準對外啟動函式
        let started = false;
        if (typeof window.startGame === 'function') {
          try { window.startGame(); started = true; } catch (e) { console.warn('window.startGame 執行異常:', e); }
        } else if (typeof window.startMission === 'function') {
          try { window.startMission(); started = true; } catch (e) { console.warn('window.startMission 執行異常:', e); }
        }

        // 2. 若無標準函式，在隱藏舊面板前點擊既有開始按鈕
        if (!started) {
          const possibleStartButtons = [
            document.getElementById('startBtn'),
            document.getElementById('start-btn'),
            document.getElementById('btnStart'),
            document.getElementById('btnStartGame'),
            document.getElementById('startGameBtn'),
            document.getElementById('enter-lab'),
            document.getElementById('start'),
            document.getElementById('coverStart')
          ];
          for (const btn of possibleStartButtons) {
            if (btn && typeof btn.click === 'function') {
              try { btn.click(); started = true; break; } catch (_) {}
            }
          }
        }

        // 3. 徹底壓制各遊戲原本舊有的登入介面
        const redundantEls = [
          document.getElementById('start-modal'),
          document.getElementById('setupCard'),
          document.getElementById('setup-screen'),
          document.getElementById('startScreen'),
          document.getElementById('intro')
        ];
        redundantEls.forEach(el => {
          if (el) el.style.display = 'none';
        });
      }
    });
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', triggerAutoLogin);
  } else {
    triggerAutoLogin();
  }

  function setTabletStudent(student, startRound = false) {
    currentStudent = { ...currentStudent, ...student, class: storageClass(student.class || student.cls) };
    tabletVerified = true;
    saveTablet(currentStudent, startRound ? null : tabletSession?.result);
    if (startRound) {
      lastRoundSubmission = undefined;
      setNextStudentShortcut(false);
    }
  }

  function attachIdentityForm(classSelect, seatSelect, nameInput) {
    const nextClass = storageClass(localStorage.getItem(LAST_CLASS_KEY));
    const current = tabletSession?.student;
    if (current?.class || nextClass) classSelect.value = current?.class || nextClass;
    if (current?.seat) seatSelect.value = current.seat;
    if (current?.name) nameInput.value = current.name;
    bindIdentityDraft(classSelect, seatSelect, nameInput);
  }

  global.BioGameSuite = {
    classOptions: DEFAULT_CLASSES.map(value => ({ value, label: displayClass(value) })),
    isValidName: checkValidName,
    setTabletStudent,
    attachIdentityForm,
    confirmNextStudent,
    noteProgress() {
      if (tabletSession) return;
      progressActivity = Date.now();
      scheduleExpiry();
    },
    showLogin: showLogin,
    showConfirmModal: showConfirmModal,
    showResult: showResult,
    getStudent: () => currentStudent,
    disableExitGuard: disableExitGuard,
    resolveStudentProfile: resolveStudentProfile,
    syncStudentToDom: syncStudentToDom,
    resolveTheme: resolveTheme,
    THEME_CONFIGS: THEME_CONFIGS,
    isTeacherPreview: () => isTeacherPreview
  };

  global.showScoreSubmitModal = function (options) {
    showResult(options || {});
  };

})(window);
