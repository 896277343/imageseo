(() => {
  'use strict';

  const PRODUCT_SCENES = [
    { value: 'hero', label: 'hero - 产品主图/多角度外观' },
    { value: 'detail', label: 'detail - 探头/接口/屏幕/内部细节' },
    { value: 'oem-custom', label: 'oem-custom - 外壳/配色/Logo/面板定制' },
    { value: 'application', label: 'application - 变电站/GIS现场应用' },
    { value: 'packaging', label: 'packaging - 仪器箱/配件/出口包装' },
  ];

  const OTHER_PRODUCT_SCENES = [
    { value: 'outsourced-equipment', label: 'outsourced-equipment - 外购/配套设备' },
    { value: 'accessory-parts', label: 'accessory-parts - 接头/管路/传感器/配件' },
    { value: 'other-models', label: 'other-models - 未建主图的其他型号/老款' },
  ];

  const FIELD_SERVICE_SCENES = [
    { value: 'onsite-testing', label: 'onsite-testing - 变电站/电厂现场检测' },
    { value: 'installation-commissioning', label: 'installation-commissioning - 现场安装调试/维保' },
    { value: 'training-support', label: 'training-support - 技术培训/售后指导' },
    { value: 'project-site', label: 'project-site - 工程项目工况/现场环境' },
  ];

  const FACTORY_SCENES = [
    { value: 'production-line', label: 'production-line - 产线组装/老化测试' },
    { value: 'calibration-qc', label: 'calibration-qc - 气体标定/质检实验室' },
    { value: 'rd-customization', label: 'rd-customization - 研发设计/模具外壳定制' },
    { value: 'warehouse-shipping', label: 'warehouse-shipping - 仓库备货/出口发货' },
  ];

  const COMPANY_TRUST_SCENES = [
    { value: 'client-visit', label: 'client-visit - 海外客户来访/验厂合影/洽谈' },
    { value: 'exhibition-event', label: 'exhibition-event - 行业展会/展位交流' },
    { value: 'certificate-award', label: 'certificate-award - 资质证书/CE/ISO/专利' },
    { value: 'team-office', label: 'team-office - 工厂外景/办公环境/团队' },
  ];

  const SCENE_MAP = {
    product: PRODUCT_SCENES,
    'other-products': OTHER_PRODUCT_SCENES,
    'field-service': FIELD_SERVICE_SCENES,
    'factory-oem': FACTORY_SCENES,
    'company-trust': COMPANY_TRUST_SCENES,
    unmatched: [{ value: 'unmatched', label: 'unmatched - 未匹配/废片' }],
  };

  const VALID_CATEGORIES = Object.keys(SCENE_MAP);

  const USAGE_OPTIONS = [
    'product-hero',
    'product-gallery',
    'product-detail',
    'oem-section',
    'other-product-catalog',
    'service-case-study',
    'factory-banner',
    'client-trust-section',
    'about-us-page',
    'application-case',
    'packaging-section',
    'skip',
  ];

  const state = {
    useLocalProxy: false,
    refs: [], // { id, file, url, modelCode, name, slug }
    items: [], // { id, file, absPath, name, size, relPath, url, status, error, result, skip }
    nasQueue: [], // remaining unprocessed files from /api/scan-dir
    nasTotal: 0,
    nasProcessed: 0,
    isRunning: false,
    stopRequested: false,
    currentFilter: 'all',
    contactSheetsCache: null,
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  const els = {
    serverStatusBadge: $('serverStatusBadge'),
    apiKey: $('apiKey'),
    apiBaseUrl: $('apiBaseUrl'),
    apiModel: $('apiModel'),
    concurrency: $('concurrency'),
    imagesPerReq: $('imagesPerReq'),
    detailMode: $('detailMode'),
    enableRefine: $('enableRefine'),
    maxEdge: $('maxEdge'),
    webpQuality: $('webpQuality'),
    factoryPrefix: $('factoryPrefix'),
    bizContext: $('bizContext'),
    btnSaveConfig: $('btnSaveConfig'),
    saveConfigStatus: $('saveConfigStatus'),
    btnTestApi: $('btnTestApi'),
    btnAddRefFiles: $('btnAddRefFiles'),
    btnAddRefFolder: $('btnAddRefFolder'),
    btnPreviewSheet: $('btnPreviewSheet'),
    btnClearRefs: $('btnClearRefs'),
    inputRefFiles: $('inputRefFiles'),
    inputRefFolder: $('inputRefFolder'),
    refEmpty: $('refEmpty'),
    refGrid: $('refGrid'),
    btnSelectRawFolder: $('btnSelectRawFolder'),
    btnSelectRawFiles: $('btnSelectRawFiles'),
    btnClearItems: $('btnClearItems'),
    rawSourceDir: $('rawSourceDir'),
    batchSize: $('batchSize'),
    btnScanNas: $('btnScanNas'),
    btnLoadNextBatch: $('btnLoadNextBatch'),
    nasScanStatus: $('nasScanStatus'),
    btnStartAnalyze: $('btnStartAnalyze'),
    btnStopAnalyze: $('btnStopAnalyze'),
    btnRetryFailed: $('btnRetryFailed'),
    inputRawFolder: $('inputRawFolder'),
    inputRawFiles: $('inputRawFiles'),
    progressWrap: $('progressWrap'),
    progressText: $('progressText'),
    progressStats: $('progressStats'),
    progressBarFill: $('progressBarFill'),
    filterTabs: $('filterTabs'),
    reviewEmpty: $('reviewEmpty'),
    reviewList: $('reviewList'),
    exportTargetDir: $('exportTargetDir'),
    btnExportDir: $('btnExportDir'),
    btnExportZip: $('btnExportZip'),
    btnSaveSession: $('btnSaveSession'),
    btnLoadSession: $('btnLoadSession'),
    inputLoadSession: $('inputLoadSession'),
    previewModal: $('previewModal'),
    modalTitle: $('modalTitle'),
    modalBody: $('modalBody'),
    btnCloseModal: $('btnCloseModal'),
  };

  // ---------- Utilities ----------
  function slugify(str) {
    return (str || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-')
      .slice(0, 80);
  }

  function parseRefFilename(filename) {
    const base = filename.replace(/\.[^.]+$/, '').trim();
    // Try splitting by underscore or first space: e.g. "PGAS-32_SF6 Leak Detector"
    const parts = base.split(/[_\s]+/).filter(Boolean);
    const modelCode = (parts[0] || base).toUpperCase();
    const displayName = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    const slug = slugify(base) || 'product';
    return { modelCode, name: displayName, slug };
  }

  function isImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith('image/')) return true;
    return /\.(jpe?g|png|webp|bmp|gif|avif)$/i.test(file.name);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function loadImageFromUrl(url, retries = 1) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('图片解码失败（NAS读取中断、本地服务断开或原图文件损坏）'));
          // Cache-bust on retry in case transient NAS error was cached
          img.src = attempt > 0 && url.startsWith('/api/local-image') ? `${url}&_r=${Date.now()}` : url;
        });
      } catch (err) {
        if (attempt < retries) {
          await sleep(800);
          continue;
        }
        throw err;
      }
    }
  }

  async function imageToResizedDataUrl(fileOrUrl, maxDim = 1024, mime = 'image/jpeg', quality = 0.85) {
    const url = typeof fileOrUrl === 'string' ? fileOrUrl : URL.createObjectURL(fileOrUrl);
    try {
      const img = await loadImageFromUrl(url);
      let { naturalWidth: w, naturalHeight: h } = img;
      if (w > maxDim || h > maxDim) {
        const scale = maxDim / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      return { dataUrl: canvas.toDataURL(mime, quality), width: w, height: h };
    } finally {
      if (typeof fileOrUrl !== 'string') URL.revokeObjectURL(url);
    }
  }

  async function convertToWebPBlob(fileOrUrl, maxEdge = 1600, quality = 0.85) {
    const isUrl = typeof fileOrUrl === 'string';
    const url = isUrl ? fileOrUrl : URL.createObjectURL(fileOrUrl);
    try {
      const img = await loadImageFromUrl(url);
      let w = img.naturalWidth;
      let h = img.naturalHeight;
      if (w > maxEdge || h > maxEdge) {
        const scale = maxEdge / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
      return { blob, width: w, height: h };
    } finally {
      if (!isUrl) URL.revokeObjectURL(url);
    }
  }

  // ---------- Settings Persistence (localStorage + config.json) ----------
  const SETTINGS_KEY = 'sf6_organizer_settings_v1';
  let saveTimer = null;

  function applySettingsObject(s) {
    if (!s || typeof s !== 'object') return;
    if (s.apiKey !== undefined && s.apiKey !== '') els.apiKey.value = s.apiKey;
    if (s.apiBaseUrl) els.apiBaseUrl.value = s.apiBaseUrl;
    if (s.apiModel) els.apiModel.value = s.apiModel;
    if (s.concurrency) els.concurrency.value = s.concurrency;
    if (s.imagesPerReq) els.imagesPerReq.value = s.imagesPerReq;
    if (s.detailMode) els.detailMode.value = s.detailMode;
    if (s.enableRefine) els.enableRefine.value = s.enableRefine;
    if (s.maxEdge) els.maxEdge.value = s.maxEdge;
    if (s.webpQuality) els.webpQuality.value = s.webpQuality;
    if (s.factoryPrefix) els.factoryPrefix.value = s.factoryPrefix;
    if (s.bizContext) els.bizContext.value = s.bizContext;
    if (s.exportTargetDir) els.exportTargetDir.value = s.exportTargetDir;
    if (s.rawSourceDir) els.rawSourceDir.value = s.rawSourceDir;
    if (s.batchSize) els.batchSize.value = s.batchSize;
  }

  function getSettingsObject() {
    return {
      apiKey: els.apiKey.value.trim(),
      apiBaseUrl: els.apiBaseUrl.value.trim(),
      apiModel: els.apiModel.value.trim(),
      concurrency: els.concurrency.value,
      imagesPerReq: els.imagesPerReq.value,
      detailMode: els.detailMode.value,
      enableRefine: els.enableRefine.value,
      maxEdge: els.maxEdge.value,
      webpQuality: els.webpQuality.value,
      factoryPrefix: els.factoryPrefix.value.trim(),
      bizContext: els.bizContext.value.trim(),
      exportTargetDir: els.exportTargetDir.value.trim(),
      rawSourceDir: els.rawSourceDir.value.trim(),
      batchSize: els.batchSize.value,
    };
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) applySettingsObject(JSON.parse(raw));
    } catch (_) {}
  }

  function showSaveStatus(msg) {
    if (!els.saveConfigStatus) return;
    els.saveConfigStatus.textContent = msg;
    els.saveConfigStatus.style.color = '#6ee7b7';
  }

  async function saveSettings(showMsg = false) {
    const s = getSettingsObject();
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch (_) {}

    if (state.useLocalProxy) {
      try {
        const res = await fetch('/api/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(s),
        });
        if (res.ok) {
          showSaveStatus('已保存到 config.json');
          return;
        }
      } catch (_) {}
    }
    if (showMsg) showSaveStatus('已保存到浏览器本地');
  }

  function scheduleSaveSettings() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveSettings(false), 300);
  }

  [
    els.apiKey,
    els.apiBaseUrl,
    els.apiModel,
    els.concurrency,
    els.imagesPerReq,
    els.detailMode,
    els.enableRefine,
    els.maxEdge,
    els.webpQuality,
    els.factoryPrefix,
    els.bizContext,
    els.exportTargetDir,
    els.rawSourceDir,
    els.batchSize,
  ].forEach((input) => {
    input.addEventListener('input', scheduleSaveSettings);
    input.addEventListener('change', () => saveSettings(true));
  });

  if (els.btnSaveConfig) {
    els.btnSaveConfig.addEventListener('click', () => saveSettings(true));
  }

  // ---------- Detect Local Server ----------
  async function detectServer() {
    if (location.protocol === 'file:') {
      state.useLocalProxy = false;
      els.serverStatusBadge.textContent = '纯本地文件模式 (直连 API)';
      els.serverStatusBadge.className = 'badge badge-yellow';
      return;
    }
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        state.useLocalProxy = true;
        els.serverStatusBadge.textContent = '本地服务模式 (防跨域代理 + NAS直写已启用)';
        els.serverStatusBadge.className = 'badge badge-green';
        // Load persisted config.json from disk
        try {
          const cfgRes = await fetch('/api/config');
          if (cfgRes.ok) {
            const cfgData = await cfgRes.json();
            if (cfgData.config && Object.keys(cfgData.config).length > 0) {
              applySettingsObject(cfgData.config);
              try {
                localStorage.setItem(SETTINGS_KEY, JSON.stringify(getSettingsObject()));
              } catch (_) {}
              showSaveStatus('已加载 config.json');
            }
          }
        } catch (_) {}
        return;
      }
    } catch (_) {}
    state.useLocalProxy = false;
    els.serverStatusBadge.textContent = '浏览器直连模式';
    els.serverStatusBadge.className = 'badge badge-blue';
  }

  // ---------- OpenAI Call (with auto-retry on transient network / 429 / 5xx errors) ----------
  async function callOpenAI(payload, maxRetries = 2) {
    const apiKey = els.apiKey.value.trim();
    const baseUrl = els.apiBaseUrl.value.trim().replace(/\/+$/, '');
    if (!apiKey) throw new Error('请先填写 OpenAI API Key');
    const targetUrl = `${baseUrl}/chat/completions`;

    let lastError;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        let res;
        if (state.useLocalProxy) {
          res = await fetch('/api/openai-proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetUrl, apiKey, payload }),
          });
        } else {
          res = await fetch(targetUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify(payload),
          });
        }

        const text = await res.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch (_) {
          throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
        }
        if (!res.ok) {
          const msg = data?.error?.message || data?.error || text.slice(0, 200);
          const err = new Error(`API 错误 (${res.status}): ${msg}`);
          err.status = res.status;
          throw err;
        }
        return data;
      } catch (err) {
        lastError = err;
        const msg = String(err.message || '');
        const isTransient =
          /Failed to fetch|NetworkError|timeout|ECONNRESET|ETIMEDOUT|502|503|504|429/i.test(msg) ||
          [429, 502, 503, 504].includes(err.status);
        if (isTransient && attempt < maxRetries) {
          await sleep(2000 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  }

  // ---------- Reference Contact Sheet Builder (3x3 larger HD tiles for industrial detail) ----------
  async function buildContactSheets() {
    if (state.refs.length === 0) return [];
    const perSheet = 9; // 3 cols x 3 rows -> sharper industrial details
    const cols = 3;
    const tileW = 420;
    const tileH = 440;
    const headerH = 48;
    const pad = 12;
    const sheets = [];

    for (let start = 0; start < state.refs.length; start += perSheet) {
      const chunk = state.refs.slice(start, start + perSheet);
      const rows = Math.ceil(chunk.length / cols);
      const canvas = document.createElement('canvas');
      canvas.width = cols * tileW + (cols + 1) * pad;
      canvas.height = rows * tileH + (rows + 1) * pad;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < chunk.length; i++) {
        const ref = chunk[i];
        const globalIdx = start + i + 1;
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = pad + col * (tileW + pad);
        const y = pad + row * (tileH + pad);

        // Tile background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, tileW, tileH);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, tileW, tileH);

        // Header bar
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x, y, tileW, headerH);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif';
        const label = `#${String(globalIdx).padStart(2, '0')} ${ref.modelCode}`;
        ctx.fillText(label.slice(0, 26), x + 8, y + 20);
        ctx.fillStyle = '#93c5fd';
        ctx.font = '12px sans-serif';
        ctx.fillText(ref.slug.slice(0, 38), x + 8, y + 37);

        // Image area
        try {
          const img = await loadImageFromUrl(ref.url);
          const availW = tileW - 12;
          const availH = tileH - headerH - 12;
          const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
          const drawW = img.naturalWidth * scale;
          const drawH = img.naturalHeight * scale;
          const drawX = x + 6 + (availW - drawW) / 2;
          const drawY = y + headerH + 6 + (availH - drawH) / 2;
          ctx.drawImage(img, drawX, drawY, drawW, drawH);
        } catch (_) {}
      }

      sheets.push(canvas.toDataURL('image/jpeg', 0.88));
    }

    state.contactSheetsCache = sheets;
    return sheets;
  }

  // ---------- Reference Products UI ----------
  function addReferenceFiles(fileList) {
    const files = Array.from(fileList).filter(isImageFile);
    if (!files.length) return;
    files.forEach((file) => {
      const parsed = parseRefFilename(file.name);
      state.refs.push({
        id: `ref_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        url: URL.createObjectURL(file),
        modelCode: parsed.modelCode,
        name: parsed.name,
        slug: parsed.slug,
      });
    });
    state.contactSheetsCache = null;
    renderRefs();
    updateButtons();
  }

  function renderRefs() {
    els.refEmpty.style.display = state.refs.length ? 'none' : 'block';
    els.refGrid.innerHTML = '';
    state.refs.forEach((ref, idx) => {
      const card = document.createElement('div');
      card.className = 'ref-card';
      card.innerHTML = `
        <div class="ref-card-top">
          <img class="ref-thumb" src="${ref.url}" alt="${ref.name}" />
          <div style="flex:1;min-width:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="ref-idx">#${String(idx + 1).padStart(2, '0')}</span>
              <button class="btn btn-sm btn-danger" data-del="${ref.id}" style="padding:2px 6px;">删除</button>
            </div>
            <div class="orig-meta" title="${ref.file.name}">${ref.file.name}</div>
          </div>
        </div>
        <div class="field">
          <label>产品型号 (Model)</label>
          <input type="text" value="${escapeHtml(ref.modelCode)}" data-field="modelCode" data-id="${ref.id}" />
        </div>
        <div class="field">
          <label>英文产品全名</label>
          <input type="text" value="${escapeHtml(ref.name)}" data-field="name" data-id="${ref.id}" />
        </div>
        <div class="field">
          <label>SEO 目录/文件前缀 (slug)</label>
          <input type="text" value="${escapeHtml(ref.slug)}" data-field="slug" data-id="${ref.id}" />
        </div>
      `;

      card.querySelector('.ref-thumb').addEventListener('click', () => {
        openModal(`参考主图 #${idx + 1} - ${ref.name}`, [ref.url]);
      });

      card.querySelector('[data-del]').addEventListener('click', () => {
        URL.revokeObjectURL(ref.url);
        state.refs = state.refs.filter((r) => r.id !== ref.id);
        state.contactSheetsCache = null;
        renderRefs();
        updateButtons();
      });

      card.querySelectorAll('input[data-field]').forEach((inp) => {
        inp.addEventListener('change', (e) => {
          const target = state.refs.find((r) => r.id === e.target.dataset.id);
          if (!target) return;
          const f = e.target.dataset.field;
          target[f] = f === 'slug' ? slugify(e.target.value) : e.target.value.trim();
          if (f === 'slug') e.target.value = target[f];
          state.contactSheetsCache = null;
        });
      });

      els.refGrid.appendChild(card);
    });
  }

  // ---------- Raw Photos Import & NAS Batch Queue ----------
  function clearCurrentItems() {
    state.items.forEach((it) => {
      if (it.file && it.url && it.url.startsWith('blob:')) URL.revokeObjectURL(it.url);
    });
    state.items = [];
    updateProgressUI();
    renderReviewList();
    updateButtons();
  }

  function updateNasStatusBox() {
    if (!state.nasTotal && !state.nasQueue.length) {
      els.nasScanStatus.style.display = 'none';
      return;
    }
    els.nasScanStatus.style.display = 'block';
    els.nasScanStatus.innerHTML = `NAS 扫描结果：共发现 <strong>${state.nasTotal}</strong> 张图片 ｜ 已处理（自动跳过）<strong>${state.nasProcessed}</strong> 张 ｜ 剩余待处理队列 <strong>${state.nasQueue.length}</strong> 张`;
  }

  async function scanNasSource() {
    if (!state.useLocalProxy) {
      alert('请通过双击“启动工具.bat”打开本地服务后再使用 NAS 目录扫描。');
      return;
    }
    const sourceDir = els.rawSourceDir.value.trim();
    const targetDir = els.exportTargetDir.value.trim();
    if (!sourceDir) {
      alert('请先填写 NAS 素材源目录路径，例如 Z:\\实拍原图 或 \\\\192.168.1.10\\photos');
      els.rawSourceDir.focus();
      return;
    }
    saveSettings(false);
    els.btnScanNas.disabled = true;
    els.btnScanNas.textContent = '扫描中...';
    try {
      const res = await fetch('/api/scan-dir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceDir, targetDir }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '扫描失败');

      state.nasTotal = data.total;
      state.nasProcessed = data.processedCount;
      state.nasQueue = data.pendingFiles || [];
      updateNasStatusBox();

      if (state.nasQueue.length === 0) {
        alert(`扫描完成！共 ${data.total} 张图片，全部已处理完毕，没有剩余待处理素材。`);
      } else if (state.items.length === 0) {
        loadNextNasBatch();
      }
    } catch (err) {
      alert(`扫描失败：${err.message}`);
    } finally {
      els.btnScanNas.disabled = false;
      els.btnScanNas.textContent = '扫描 NAS 目录';
      updateButtons();
    }
  }

  function loadNextNasBatch() {
    if (state.isRunning) return;
    if (!state.nasQueue.length) {
      alert('当前队列里没有更多待处理图片了。如需重新扫描，请点“扫描 NAS 目录”。');
      return;
    }
    if (state.items.some((it) => it.status === 'done' && !it.exported)) {
      if (!confirm('当前批次有已识别但尚未导出的图片，加载下一批会清空当前列表。确定继续吗？')) {
        return;
      }
    }
    clearCurrentItems();
    const count = Math.max(10, parseInt(els.batchSize.value, 10) || 100);
    const batch = state.nasQueue.splice(0, count);
    batch.forEach((f) => {
      state.items.push({
        id: `nas_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file: null,
        absPath: f.absPath,
        name: f.name,
        size: f.size || 0,
        relPath: f.relPath,
        url: `/api/local-image?path=${encodeURIComponent(f.absPath)}`,
        status: 'pending',
        error: '',
        skip: false,
        exported: false,
        result: null,
      });
    });
    els.progressWrap.style.display = 'block';
    updateNasStatusBox();
    updateProgressUI();
    renderReviewList();
    updateButtons();
  }

  async function addRawFiles(fileList) {
    const files = Array.from(fileList).filter(isImageFile);
    if (!files.length) return;
    for (const file of files) {
      const relPath = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
      if (state.items.some((it) => it.relPath === relPath && it.size === file.size)) continue;
      state.items.push({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        absPath: null,
        name: file.name,
        size: file.size || 0,
        relPath,
        url: URL.createObjectURL(file),
        status: 'pending', // pending | running | done | error
        error: '',
        skip: false,
        exported: false,
        result: null,
      });
    }
    els.progressWrap.style.display = 'block';
    updateProgressUI();
    renderReviewList();
    updateButtons();
  }

  // ---------- AI Analysis Pipeline (Single + Multi-Image Cost-Saving Batch + Bailian/Ollama Fallback) ----------
  function safeExtractJson(rawText) {
    const text = String(rawText || '').trim();
    if (!text) throw new Error('模型未返回有效内容');
    try {
      return JSON.parse(text);
    } catch (_) {}
    // Try extracting ```json ... ``` fenced block
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) {
      try {
        return JSON.parse(fence[1].trim());
      } catch (_) {}
    }
    // Try outermost { ... }
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(text.slice(start, end + 1));
    }
    throw new Error(`无法解析模型返回的 JSON：${text.slice(0, 160)}`);
  }

  let disableResponseFormatForSession = false;

  async function callOpenAIWithJsonFallback(payload) {
    const reqPayload = { ...payload };
    if (disableResponseFormatForSession) {
      delete reqPayload.response_format;
    }
    try {
      return await callOpenAI(reqPayload);
    } catch (err) {
      const msg = String(err.message || '');
      // Bailian / Ollama / some open-source VL models reject response_format: json_object
      if (
        reqPayload.response_format &&
        /400|response_format|json_object|InvalidParameter|not support/i.test(msg)
      ) {
        disableResponseFormatForSession = true;
        const retryPayload = { ...reqPayload };
        delete retryPayload.response_format;
        return await callOpenAI(retryPayload);
      }
      throw err;
    }
  }

  function buildSystemPrompt(batchCount = 1) {
    const biz = els.bizContext.value.trim();
    const productListText = state.refs.length
      ? state.refs
          .map(
            (r, i) =>
              `#${String(i + 1).padStart(2, '0')} | slug: "${r.slug}" | model: "${r.modelCode}" | name: "${r.name}"`
          )
          .join('\n')
      : '(No reference products provided; classify as factory-oem or unmatched)';

    const itemSchema = `{
  ${batchCount > 1 ? '"index": number (exact integer index of the target image, starting from 0),\n  ' : ''}"category_type": "product" | "other-products" | "field-service" | "factory-oem" | "company-trust" | "unmatched",
  "matched_product_slug": string or null (MUST exactly match one of the catalog slugs above if category_type is "product", otherwise null),
  "top_candidates": array of 1 to 3 catalog slugs ranked from most visually similar to least (only when category_type is "product"; include ALL visually similar models!),
  "confidence": "high" | "medium" | "low",
  "scene": string,
  "seo_slug_suffix": string (2 to 5 lowercase hyphenated English words describing the specific subject/angle/scene, e.g. "front-view", "sf6-valve-adapter", "substation-onsite-service", "overseas-client-factory-visit"; DO NOT repeat the product slug),
  "title": string (concise professional B2B English image title),
  "alt_text": string (natural SEO English alt text 8-18 words, accurate to what is visually shown),
  "visual_summary": string (1-2 concise English sentences describing the exact visual content, framing, lighting, and whether people/logos/text appear, so a website-building AI knows how to use this photo),
  "tags": array of 3 to 6 concise lowercase English search keywords (e.g. ["sf6", "red-cabinet", "recovery-unit", "oem-factory", "client-visit"]),
  "recommended_pages": array of 1 to 3 target website pages (choose from: ["homepage", "product-detail", "oem-odm-page", "factory-tour", "field-service-cases", "about-us", "certificates", "accessories-catalog"]),
  "suggested_usage": "product-hero" | "product-gallery" | "product-detail" | "oem-section" | "other-product-catalog" | "service-case-study" | "factory-banner" | "client-trust-section" | "about-us-page" | "application-case" | "packaging-section" | "skip",
  "reason_zh": string (brief 1-sentence Chinese explanation of why it matched this category/product/scene)
}`;

    const outputInstruction =
      batchCount > 1
        ? `You will receive ${batchCount} TARGET photos labeled TARGET IMAGE [index=0] through [index=${batchCount - 1}].
Classify ALL ${batchCount} target photos and return ONE STRICT JSON object with key "results" containing an array of ${batchCount} objects:
{
  "results": [
    ${itemSchema}
  ]
}
Every target index 0..${batchCount - 1} MUST appear exactly once.`
        : `Classify the TARGET photo into STRICT JSON with these exact keys:
${itemSchema}`;

    return `You are a senior B2B industrial photography curator, visual knowledge-base architect, and technical SEO specialist for an OEM/ODM factory.
Business context: ${biz}

We are building a structured AI-readable Visual Asset Knowledge Base for overseas B2B websites (Next.js + WordPress). Every usable photo should be categorized cleanly into ONE of these 5 valuable B2B buckets (use "unmatched" ONLY for blurry, accidental, corrupted, or completely irrelevant junk photos):
1. "product": Matches one of the factory's official catalog products shown in the reference contact sheets.
   - Allowed scenes: ["hero", "detail", "oem-custom", "application", "packaging"]
2. "other-products": Equipment, instruments, valves, adapters, hoses, accessories, or outsourced/unlisted models that are clearly industrial products/parts, but NOT in the official reference contact sheets.
   - Allowed scenes: ["outsourced-equipment", "accessory-parts", "other-models"]
3. "field-service": Engineers performing on-site testing, installation, commissioning, maintenance, technical training, or substation/power-plant project site photos.
   - Allowed scenes: ["onsite-testing", "installation-commissioning", "training-support", "project-site"]
4. "factory-oem": Factory manufacturing capability — production line, assembly, aging test, SF6 calibration/QC lab, R&D/enclosure customization, warehouse/export wooden crates.
   - Allowed scenes: ["production-line", "calibration-qc", "rd-customization", "warehouse-shipping"]
5. "company-trust": Overseas/domestic client visits, factory inspection group photos, business meetings, trade show exhibitions, CE/ISO certificates/patents, company building/team.
   - Allowed scenes: ["client-visit", "exhibition-event", "certificate-award", "team-office"]
6. "unmatched": ONLY blurry, accidental, or totally unusable photos (scene: "unmatched", suggested_usage: "skip").

You will receive:
- Reference contact sheet image(s) showing the factory's official product catalog with numbered labels (#01, #02...).
- Target photo(s) to classify and index into the knowledge base.

Official Product Catalog:
${productListText}

${outputInstruction}

Rules:
- Never force-match an unrelated/outsourced product to a catalog model. If it is clearly an industrial device/accessory NOT in the catalog sheets, put it in "other-products" and name what it is accurately in seo_slug_suffix, title, and alt_text.
- Output ONLY valid JSON (no extra commentary).`;
  }

  function normalizeResult(parsed) {
    let catType = VALID_CATEGORIES.includes(parsed.category_type) ? parsed.category_type : 'unmatched';

    let matchedSlug = parsed.matched_product_slug || '';
    if (catType === 'product' && !state.refs.some((r) => r.slug === matchedSlug)) {
      const found = state.refs.find(
        (r) =>
          slugify(r.slug) === slugify(matchedSlug) ||
          r.modelCode.toLowerCase() === String(matchedSlug).toLowerCase()
      );
      if (found) {
        matchedSlug = found.slug;
      } else {
        catType = 'other-products';
        matchedSlug = '';
      }
    }

    const validScenes = (SCENE_MAP[catType] || SCENE_MAP.unmatched).map((s) => s.value);
    let scene = parsed.scene || validScenes[0];
    if (!validScenes.includes(scene)) scene = validScenes[0];

    const topCandidates = Array.isArray(parsed.top_candidates)
      ? parsed.top_candidates
          .map((s) => {
            const f = state.refs.find(
              (r) => r.slug === s || slugify(r.slug) === slugify(s) || r.modelCode.toLowerCase() === String(s).toLowerCase()
            );
            return f ? f.slug : null;
          })
          .filter(Boolean)
      : [];
    if (catType === 'product' && matchedSlug && !topCandidates.includes(matchedSlug)) {
      topCandidates.unshift(matchedSlug);
    }

    const tags = Array.isArray(parsed.tags)
      ? parsed.tags.map((t) => slugify(String(t))).filter(Boolean).slice(0, 8)
      : [];
    const recommendedPages = Array.isArray(parsed.recommended_pages)
      ? parsed.recommended_pages.map((p) => slugify(String(p))).filter(Boolean).slice(0, 4)
      : [];

    return {
      category_type: catType,
      matched_product_slug: catType === 'product' ? matchedSlug : '',
      top_candidates: Array.from(new Set(topCandidates)).slice(0, 3),
      confidence: ['high', 'medium', 'low'].includes(parsed.confidence) ? parsed.confidence : 'medium',
      scene,
      seo_slug_suffix: slugify(parsed.seo_slug_suffix || 'photo') || 'photo',
      title: String(parsed.title || '').trim(),
      alt_text: String(parsed.alt_text || '').trim(),
      visual_summary: String(parsed.visual_summary || '').trim(),
      tags,
      recommended_pages: recommendedPages,
      suggested_usage: USAGE_OPTIONS.includes(parsed.suggested_usage) ? parsed.suggested_usage : 'product-gallery',
      reason_zh: String(parsed.reason_zh || '').trim(),
    };
  }

  // ---------- Stage 2: Side-by-Side HD Verification for Similar Industrial Models ----------
  async function buildSideBySideImage(item, candidateRefs) {
    const panels = [
      { label: 'TARGET PHOTO (待识别图)', url: item.file ? URL.createObjectURL(item.file) : item.url, revoke: Boolean(item.file), headerBg: '#b91c1c' },
      ...candidateRefs.map((ref, i) => ({
        label: `CANDIDATE ${String.fromCharCode(65 + i)}: ${ref.modelCode} (${ref.slug})`,
        url: ref.url,
        revoke: false,
        headerBg: '#0f172a',
      })),
    ];

    const panelW = 460;
    const panelH = 500;
    const headerH = 44;
    const pad = 12;
    const canvas = document.createElement('canvas');
    canvas.width = panels.length * panelW + (panels.length + 1) * pad;
    canvas.height = panelH + pad * 2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    try {
      for (let i = 0; i < panels.length; i++) {
        const p = panels[i];
        const x = pad + i * (panelW + pad);
        const y = pad;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, panelW, panelH);
        ctx.strokeStyle = i === 0 ? '#dc2626' : '#475569';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, panelW, panelH);

        ctx.fillStyle = p.headerBg;
        ctx.fillRect(x, y, panelW, headerH);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(p.label.slice(0, 42), x + 10, y + 28);

        try {
          const img = await loadImageFromUrl(p.url);
          const availW = panelW - 12;
          const availH = panelH - headerH - 12;
          const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
          const drawW = img.naturalWidth * scale;
          const drawH = img.naturalHeight * scale;
          const drawX = x + 6 + (availW - drawW) / 2;
          const drawY = y + headerH + 6 + (availH - drawH) / 2;
          ctx.drawImage(img, drawX, drawY, drawW, drawH);
        } catch (_) {}
      }
      return canvas.toDataURL('image/jpeg', 0.9);
    } finally {
      panels.forEach((p) => {
        if (p.revoke) URL.revokeObjectURL(p.url);
      });
    }
  }

  async function refineProductMatch(item) {
    if (els.enableRefine?.value !== 'on') return;
    if (!item.result || item.result.category_type !== 'product') return;
    const candSlugs = item.result.top_candidates || [];
    const candRefs = candSlugs
      .map((slug) => state.refs.find((r) => r.slug === slug))
      .filter(Boolean);

    // Only need side-by-side verification when there are at least 2 visually similar candidates
    if (candRefs.length < 2) return;

    const sideBySideUrl = await buildSideBySideImage(item, candRefs);
    const candDesc = candRefs
      .map(
        (r, i) =>
          `CANDIDATE ${String.fromCharCode(65 + i)}: slug="${r.slug}", model="${r.modelCode}", name="${r.name}"`
      )
      .join('\n');

    const prompt = `You are doing a strict fine-grained visual verification between ONE TARGET industrial equipment photo (left red-bordered panel) and ${candRefs.length} candidate reference models (right panels).

Candidates:
${candDesc}

Carefully inspect EXACT structural differences:
1. Overall height-to-width proportion (tall multi-tier cabinet vs compact short cabinet).
2. Number of vertical tiers / stacked perforated mesh doors or panels (e.g., 2 stacked mesh panels vs 1 single mesh panel).
3. Control panel layout (screen size/position, gauges, switches, knobs).
4. Left/right side structure (hose reel/compartment, handles, frame bars).

Return STRICT JSON only:
{
  "matched_product_slug": string (exact slug of the TRUE matching candidate),
  "confidence": "high" | "medium" | "low",
  "reason_zh": string (1 concise Chinese sentence pointing out the key structural feature that distinguishes it from the other candidate(s))
}`;

    try {
      const data = await callOpenAIWithJsonFallback({
        model: els.apiModel.value.trim() || 'qwen3-vl-plus',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: sideBySideUrl, detail: 'high' } },
            ],
          },
        ],
      });
      const content = data?.choices?.[0]?.message?.content;
      const verified = safeExtractJson(content);
      const matchedRef = candRefs.find(
        (r) =>
          r.slug === verified.matched_product_slug ||
          slugify(r.slug) === slugify(verified.matched_product_slug) ||
          r.modelCode.toLowerCase() === String(verified.matched_product_slug || '').toLowerCase()
      );
      if (matchedRef) {
        const oldRef = state.refs.find((r) => r.slug === item.result.matched_product_slug);
        item.result.matched_product_slug = matchedRef.slug;
        if (['high', 'medium', 'low'].includes(verified.confidence)) {
          item.result.confidence = verified.confidence;
        }
        if (verified.reason_zh) {
          item.result.reason_zh = `[二次精比] ${verified.reason_zh}`;
        }
        // If the model changed from wrong SKU to right SKU, also fix Title & Alt Text model code!
        if (oldRef && oldRef.slug !== matchedRef.slug) {
          const escCode = oldRef.modelCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = new RegExp(escCode, 'gi');
          item.result.title = item.result.title.replace(re, matchedRef.modelCode);
          item.result.alt_text = item.result.alt_text.replace(re, matchedRef.modelCode);
        }
      }
    } catch (_) {
      // Keep Stage 1 result if refinement fails
    }
  }

  async function analyzeOneItem(item, sheets) {
    item.status = 'running';
    item.error = '';
    updateProgressUI();

    const detail = els.detailMode.value === 'low' ? 'low' : 'high';
    const targetMaxDim = detail === 'low' ? 768 : 1024;
    const targetImg = await imageToResizedDataUrl(item.file || item.url, targetMaxDim, 'image/jpeg', 0.82);

    const userContent = [];
    sheets.forEach((sheetUrl, idx) => {
      userContent.push({
        type: 'text',
        text: `Reference Product Catalog Sheet ${idx + 1}/${sheets.length}:`,
      });
      userContent.push({
        type: 'image_url',
        image_url: { url: sheetUrl, detail },
      });
    });

    userContent.push({
      type: 'text',
      text: `Now analyze this TARGET photo (original relative path: ${item.relPath}). Return strict JSON only.`,
    });
    userContent.push({
      type: 'image_url',
      image_url: { url: targetImg.dataUrl, detail: detail === 'low' ? 'low' : 'auto' },
    });

    const payload = {
      model: els.apiModel.value.trim() || 'qwen-vl-plus',
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: buildSystemPrompt(1) },
        { role: 'user', content: userContent },
      ],
    };

    const data = await callOpenAIWithJsonFallback(payload);
    const content = data?.choices?.[0]?.message?.content;
    const parsed = safeExtractJson(content);

    item.result = normalizeResult(parsed);
    await refineProductMatch(item);
    if (item.result.suggested_usage === 'skip') {
      item.skip = true;
    }
    item.status = 'done';
  }

  async function analyzeChunk(chunk, sheets) {
    if (chunk.length === 1) {
      try {
        await analyzeOneItem(chunk[0], sheets);
      } catch (err) {
        chunk[0].status = 'error';
        chunk[0].error = err.message || String(err);
      }
      return;
    }

    chunk.forEach((it) => {
      it.status = 'running';
      it.error = '';
    });
    updateProgressUI();

    const detail = els.detailMode.value === 'low' ? 'low' : 'high';
    const targetMaxDim = detail === 'low' ? 768 : 960;

    try {
      const userContent = [];
      sheets.forEach((sheetUrl, idx) => {
        userContent.push({
          type: 'text',
          text: `Reference Product Catalog Sheet ${idx + 1}/${sheets.length}:`,
        });
        userContent.push({
          type: 'image_url',
          image_url: { url: sheetUrl, detail },
        });
      });

      for (let i = 0; i < chunk.length; i++) {
        const item = chunk[i];
        const targetImg = await imageToResizedDataUrl(item.file || item.url, targetMaxDim, 'image/jpeg', 0.8);
        userContent.push({
          type: 'text',
          text: `TARGET IMAGE [index=${i}] (original path: ${item.relPath}):`,
        });
        userContent.push({
          type: 'image_url',
          image_url: { url: targetImg.dataUrl, detail: detail === 'low' ? 'low' : 'auto' },
        });
      }

      userContent.push({
        type: 'text',
        text: `Return strict JSON {"results": [...]} with all ${chunk.length} items indexed 0 to ${chunk.length - 1}.`,
      });

      const payload = {
        model: els.apiModel.value.trim() || 'qwen-vl-plus',
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: buildSystemPrompt(chunk.length) },
          { role: 'user', content: userContent },
        ],
      };

      const data = await callOpenAIWithJsonFallback(payload);
      const content = data?.choices?.[0]?.message?.content;
      const parsed = safeExtractJson(content);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.results) ? parsed.results : [];

      const byIndex = new Map();
      list.forEach((entry, arrIdx) => {
        const idx = typeof entry?.index === 'number' ? entry.index : arrIdx;
        if (idx >= 0 && idx < chunk.length && !byIndex.has(idx)) {
          byIndex.set(idx, entry);
        }
      });

      // Apply matched results and auto-fallback to single-image for any missing index
      for (let i = 0; i < chunk.length; i++) {
        const item = chunk[i];
        const entry = byIndex.get(i);
        if (entry) {
          item.result = normalizeResult(entry);
          await refineProductMatch(item);
          if (item.result.suggested_usage === 'skip') item.skip = true;
          item.status = 'done';
        } else if (!state.stopRequested) {
          try {
            await analyzeOneItem(item, sheets);
          } catch (err) {
            item.status = 'error';
            item.error = err.message || String(err);
          }
        } else {
          item.status = 'pending';
        }
      }
    } catch (batchErr) {
      // If batch request itself failed (e.g. model limits image count per request), fallback to single-image gracefully
      for (const item of chunk) {
        if (state.stopRequested) {
          item.status = 'pending';
          continue;
        }
        try {
          await analyzeOneItem(item, sheets);
        } catch (err) {
          item.status = 'error';
          item.error = err.message || batchErr.message || String(err);
        }
      }
    }
  }

  async function runBatchAnalyze(onlyFailed = false) {
    if (state.isRunning) return;
    if (!els.apiKey.value.trim()) {
      alert('请先在第 1 步填写 API Key（本地 Ollama 可随便填 ollama）');
      els.apiKey.focus();
      return;
    }

    const queue = state.items.filter((it) =>
      onlyFailed ? it.status === 'error' : it.status === 'pending' || it.status === 'error'
    );
    if (!queue.length) {
      alert('没有需要识别的素材。');
      return;
    }

    state.isRunning = true;
    state.stopRequested = false;
    disableResponseFormatForSession = false;
    updateButtons();

    els.progressText.textContent = '正在生成产品参考图鉴...';
    const sheets = state.contactSheetsCache || (await buildContactSheets());

    const imagesPerReq = Math.max(1, Math.min(6, parseInt(els.imagesPerReq.value, 10) || 4));
    const chunks = [];
    for (let i = 0; i < queue.length; i += imagesPerReq) {
      chunks.push(queue.slice(i, i + imagesPerReq));
    }

    const concurrency = Math.max(1, Math.min(5, parseInt(els.concurrency.value, 10) || 2));
    let cursor = 0;

    async function worker() {
      while (cursor < chunks.length && !state.stopRequested) {
        const chunk = chunks[cursor++];
        await analyzeChunk(chunk, sheets);
        updateProgressUI();
        renderReviewList();
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));

    state.isRunning = false;
    state.stopRequested = false;
    updateProgressUI();
    renderReviewList();
    updateButtons();
  }

  // ---------- Output Path Computation (with auto-dedup numbering) ----------
  function computeExportPlan() {
    const factoryPrefix = slugify(els.factoryPrefix.value) || 'sf6-equipment-oem';
    const counterMap = new Map();
    const plan = new Map(); // item.id -> { folderPath, filename, fullPath }

    for (const item of state.items) {
      if (item.skip || item.status !== 'done' || !item.result) continue;
      const r = item.result;
      let folderPath = 'unmatched';
      let baseName = slugify(r.seo_slug_suffix) || 'unmatched-photo';

      if (r.category_type === 'product' && r.matched_product_slug) {
        const prodSlug = slugify(r.matched_product_slug);
        folderPath = `products/${prodSlug}/${r.scene || 'hero'}`;
        baseName = `${prodSlug}-${slugify(r.seo_slug_suffix) || r.scene || 'view'}`;
      } else if (r.category_type === 'other-products') {
        const sc = r.scene || 'outsourced-equipment';
        folderPath = `other-products/${sc}`;
        baseName = `${slugify(r.seo_slug_suffix) || sc}`;
      } else if (r.category_type === 'field-service') {
        const sc = r.scene || 'onsite-testing';
        folderPath = `field-service/${sc}`;
        baseName = `sf6-service-${slugify(r.seo_slug_suffix) || sc}`;
      } else if (r.category_type === 'factory-oem') {
        const sc = r.scene || 'production-line';
        folderPath = `factory-oem/${sc}`;
        baseName = `${factoryPrefix}-${sc}-${slugify(r.seo_slug_suffix) || 'view'}`;
      } else if (r.category_type === 'company-trust') {
        const sc = r.scene || 'client-visit';
        folderPath = `company-trust/${sc}`;
        baseName = `${factoryPrefix}-${sc}-${slugify(r.seo_slug_suffix) || 'photo'}`;
      } else {
        folderPath = 'unmatched';
        baseName = `unmatched-${slugify(r.seo_slug_suffix) || slugify((item.name || '').replace(/\.[^.]+$/, '')) || 'photo'}`;
      }

      const key = `${folderPath}/${baseName}`;
      const seq = (counterMap.get(key) || 0) + 1;
      counterMap.set(key, seq);
      const filename = `${baseName}-${String(seq).padStart(2, '0')}.webp`;
      plan.set(item.id, {
        folderPath,
        filename,
        fullPath: `${folderPath}/${filename}`,
      });
    }
    return plan;
  }

  // ---------- Review List UI ----------
  function getCounts() {
    let product = 0,
      otherProd = 0,
      service = 0,
      factory = 0,
      trust = 0,
      low = 0,
      unmatched = 0,
      error = 0,
      skipped = 0;
    for (const it of state.items) {
      if (it.skip) skipped++;
      if (it.status === 'error') error++;
      if (it.result) {
        const ct = it.result.category_type;
        if (ct === 'product') product++;
        else if (ct === 'other-products') otherProd++;
        else if (ct === 'field-service') service++;
        else if (ct === 'factory-oem') factory++;
        else if (ct === 'company-trust') trust++;
        else unmatched++;
        if (it.result.confidence === 'low' || it.result.confidence === 'medium') low++;
      }
    }
    return { all: state.items.length, product, otherProd, service, factory, trust, low, unmatched, error, skipped };
  }

  function updateProgressUI() {
    const total = state.items.length;
    const done = state.items.filter((i) => i.status === 'done').length;
    const err = state.items.filter((i) => i.status === 'error').length;
    const running = state.items.filter((i) => i.status === 'running').length;
    const pending = total - done - err - running;

    const pct = total ? Math.round(((done + err) / total) * 100) : 0;
    els.progressBarFill.style.width = `${pct}%`;
    els.progressText.textContent = state.isRunning
      ? `正在识别中 (${done + err}/${total})...`
      : `共 ${total} 张素材（已完成 ${done} 张）`;
    els.progressStats.textContent = `待识别: ${pending} | 识别中: ${running} | 完成: ${done} | 失败: ${err}`;

    const c = getCounts();
    $('cntAll').textContent = c.all;
    $('cntProduct').textContent = c.product;
    if ($('cntOtherProd')) $('cntOtherProd').textContent = c.otherProd;
    if ($('cntService')) $('cntService').textContent = c.service;
    $('cntFactory').textContent = c.factory;
    if ($('cntTrust')) $('cntTrust').textContent = c.trust;
    $('cntLow').textContent = c.low;
    $('cntUnmatched').textContent = c.unmatched;
    $('cntError').textContent = c.error;
    $('cntSkipped').textContent = c.skipped;
  }

  function matchesFilter(item) {
    const f = state.currentFilter;
    if (f === 'all') return true;
    if (f === 'skipped') return item.skip;
    if (f === 'error') return item.status === 'error';
    if (!item.result) return false;
    if (['product', 'other-products', 'field-service', 'factory-oem', 'company-trust', 'unmatched'].includes(f)) {
      return item.result.category_type === f;
    }
    if (f === 'low') return item.result.confidence === 'low' || item.result.confidence === 'medium';
    return true;
  }

  function renderReviewList() {
    const visible = state.items.filter(matchesFilter);
    els.reviewEmpty.style.display = visible.length ? 'none' : 'block';
    els.reviewList.innerHTML = '';

    const plan = computeExportPlan();

    visible.forEach((item) => {
      const card = document.createElement('div');
      card.className = `review-card ${item.skip ? 'is-skipped' : ''}`;

      const statusBadge =
        item.status === 'done'
          ? item.result.confidence === 'high'
            ? '<span class="badge badge-green">高置信度</span>'
            : item.result.confidence === 'medium'
            ? '<span class="badge badge-yellow">中置信度 · 建议复核</span>'
            : '<span class="badge badge-red">低置信度 · 请核对</span>'
          : item.status === 'running'
          ? '<span class="badge badge-blue">识别中...</span>'
          : item.status === 'error'
          ? '<span class="badge badge-red">识别失败</span>'
          : '<span class="badge badge-gray">待识别</span>';

      const r = item.result;
      const exportInfo = plan.get(item.id);

      let rightHtml = '';
      if (item.status === 'error') {
        rightHtml = `
          <div class="review-top-row">
            ${statusBadge}
            <button class="btn btn-sm" data-retry="${item.id}">重试此图</button>
          </div>
          <div class="reason-box" style="border-left-color:var(--danger);color:#fca5a5;">${escapeHtml(item.error)}</div>
        `;
      } else if (!r) {
        rightHtml = `
          <div class="review-top-row">${statusBadge}</div>
          <p class="hint">点击上方“开始 AI 批量识别”进行分析。</p>
        `;
      } else {
        const sceneOptions = SCENE_MAP[r.category_type] || SCENE_MAP.unmatched;

        rightHtml = `
          <div class="review-top-row">
            <div class="actions-row">
              ${statusBadge}
              <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;">
                <input type="checkbox" data-skip="${item.id}" ${item.skip ? 'checked' : ''} /> 跳过不导出
              </label>
            </div>
            <button class="btn btn-sm" data-retry="${item.id}">重新识别</button>
          </div>

          ${r.reason_zh ? `<div class="reason-box">AI 判断：${escapeHtml(r.reason_zh)}</div>` : ''}

          <div class="output-preview">
            导出路径：${item.skip ? '（已跳过）' : exportInfo ? escapeHtml(exportInfo.fullPath) : '-'}
          </div>

          <div class="review-fields">
            <div class="field">
              <label>知识库大类</label>
              <select data-edit="category_type" data-id="${item.id}">
                <option value="product" ${r.category_type === 'product' ? 'selected' : ''}>主力产品 (products)</option>
                <option value="other-products" ${r.category_type === 'other-products' ? 'selected' : ''}>外购/未建主图产品 (other-products)</option>
                <option value="field-service" ${r.category_type === 'field-service' ? 'selected' : ''}>现场服务与案例 (field-service)</option>
                <option value="factory-oem" ${r.category_type === 'factory-oem' ? 'selected' : ''}>工厂/OEM实力 (factory-oem)</option>
                <option value="company-trust" ${r.category_type === 'company-trust' ? 'selected' : ''}>客户来访/展会/资质 (company-trust)</option>
                <option value="unmatched" ${r.category_type === 'unmatched' ? 'selected' : ''}>未匹配/废片 (unmatched)</option>
              </select>
            </div>

            ${
              r.category_type === 'product'
                ? `<div class="field">
                    <label>对应产品型号</label>
                    <select data-edit="matched_product_slug" data-id="${item.id}">
                      <option value="">-- 请选择产品 --</option>
                      ${state.refs
                        .map(
                          (ref) =>
                            `<option value="${escapeHtml(ref.slug)}" ${
                              r.matched_product_slug === ref.slug ? 'selected' : ''
                            }>${escapeHtml(ref.modelCode)} (${escapeHtml(ref.slug)})</option>`
                        )
                        .join('')}
                    </select>
                  </div>`
                : ''
            }

            <div class="field">
              <label>场景目录</label>
              <select data-edit="scene" data-id="${item.id}">
                ${sceneOptions
                  .map(
                    (s) =>
                      `<option value="${s.value}" ${r.scene === s.value ? 'selected' : ''}>${s.label}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div class="field">
              <label>SEO 文件名后缀 (英文小写连字符)</label>
              <input type="text" value="${escapeHtml(r.seo_slug_suffix)}" data-edit="seo_slug_suffix" data-id="${item.id}" />
            </div>

            <div class="field">
              <label>建站建议用途 (suggested_usage)</label>
              <select data-edit="suggested_usage" data-id="${item.id}">
                ${USAGE_OPTIONS.map(
                  (u) => `<option value="${u}" ${r.suggested_usage === u ? 'selected' : ''}>${u}</option>`
                ).join('')}
              </select>
            </div>
          </div>

          <div class="review-fields">
            <div class="field">
              <label>SEO Title</label>
              <input type="text" value="${escapeHtml(r.title)}" data-edit="title" data-id="${item.id}" />
            </div>
            <div class="field">
              <label>SEO Alt Text</label>
              <input type="text" value="${escapeHtml(r.alt_text)}" data-edit="alt_text" data-id="${item.id}" />
            </div>
            <div class="field">
              <label>AI 知识库标签 (Tags，逗号分隔)</label>
              <input type="text" value="${escapeHtml((r.tags || []).join(', '))}" data-edit="tags" data-id="${item.id}" />
            </div>
          </div>
          ${r.visual_summary ? `<div class="orig-meta" style="color:#94a3b8;">画面知识库描述：${escapeHtml(r.visual_summary)}</div>` : ''}
        `;
      }

      card.innerHTML = `
        <div class="review-left">
          <img class="review-thumb" loading="lazy" src="${item.url}" alt="${escapeHtml(item.name)}" />
          <div class="orig-meta" title="${escapeHtml(item.relPath)}">原图：${escapeHtml(item.relPath)}</div>
          <div class="orig-meta">大小：${((item.size || 0) / 1024).toFixed(0)} KB</div>
        </div>
        <div class="review-right">${rightHtml}</div>
      `;

      card.querySelector('.review-thumb').addEventListener('click', () => {
        openModal(`原图预览：${item.relPath}`, [item.url]);
      });

      const skipChk = card.querySelector('[data-skip]');
      if (skipChk) {
        skipChk.addEventListener('change', (e) => {
          item.skip = e.target.checked;
          updateProgressUI();
          renderReviewList();
        });
      }

      const retryBtn = card.querySelector('[data-retry]');
      if (retryBtn) {
        retryBtn.addEventListener('click', async () => {
          if (state.isRunning) return;
          const sheets = state.contactSheetsCache || (await buildContactSheets());
          try {
            await analyzeOneItem(item, sheets);
          } catch (err) {
            item.status = 'error';
            item.error = err.message || String(err);
          }
          updateProgressUI();
          renderReviewList();
        });
      }

      card.querySelectorAll('[data-edit]').forEach((el) => {
        el.addEventListener('change', (e) => {
          const field = e.target.dataset.edit;
          const val = e.target.value;
          if (!item.result) return;
          if (field === 'category_type') {
            item.result.category_type = val;
            const scenes = SCENE_MAP[val] || SCENE_MAP.unmatched;
            item.result.scene = scenes[0].value;
            if (val === 'product') {
              if (!item.result.matched_product_slug && state.refs[0]) {
                item.result.matched_product_slug = state.refs[0].slug;
              }
            } else {
              item.result.matched_product_slug = '';
            }
            updateProgressUI();
            renderReviewList();
          } else if (field === 'seo_slug_suffix') {
            item.result.seo_slug_suffix = slugify(val) || 'view';
            renderReviewList();
          } else if (field === 'tags') {
            item.result.tags = val
              .split(/[,，;；]+/)
              .map((t) => slugify(t))
              .filter(Boolean);
          } else {
            item.result[field] = val;
            if (field === 'matched_product_slug' || field === 'scene') {
              renderReviewList();
            }
          }
        });
      });

      els.reviewList.appendChild(card);
    });
  }

  // ---------- Export Pipeline (Folder & Pure-JS ZIP) ----------
  function buildCsv(records) {
    const headers = [
      'original_path',
      'output_path',
      'filename',
      'category_type',
      'product_slug',
      'scene',
      'title',
      'alt_text',
      'suggested_usage',
      'width',
      'height',
      'size_kb',
    ];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.join(',')];
    records.forEach((r) => {
      lines.push(headers.map((h) => esc(r[h])).join(','));
    });
    return '\uFEFF' + lines.join('\r\n');
  }

  async function prepareExportEntries(onProgress) {
    const plan = computeExportPlan();
    const maxEdge = Math.max(400, parseInt(els.maxEdge.value, 10) || 1600);
    const quality = Math.min(0.98, Math.max(0.5, parseFloat(els.webpQuality.value) || 0.85));

    const toExport = state.items.filter((it) => plan.has(it.id));
    if (!toExport.length) throw new Error('没有可导出的已识别图片。');

    const files = []; // { path, bytes: Uint8Array }
    const manifestAssets = [];

    for (let i = 0; i < toExport.length; i++) {
      const item = toExport[i];
      const info = plan.get(item.id);
      if (onProgress) onProgress(`正在转换 WebP (${i + 1}/${toExport.length}): ${info.filename}`);

      const { blob, width, height } = await convertToWebPBlob(item.file || item.url, maxEdge, quality);
      const buf = new Uint8Array(await blob.arrayBuffer());

      files.push({ path: info.fullPath, bytes: buf });

      manifestAssets.push({
        original_path: item.relPath,
        output_path: info.fullPath,
        filename: info.filename,
        category_type: item.result.category_type,
        product_slug: item.result.matched_product_slug || null,
        scene: item.result.scene,
        title: item.result.title,
        alt_text: item.result.alt_text,
        visual_summary: item.result.visual_summary || '',
        tags: item.result.tags || [],
        recommended_pages: item.result.recommended_pages || [],
        suggested_usage: item.result.suggested_usage,
        width,
        height,
        size_kb: Math.round((buf.byteLength / 1024) * 10) / 10,
      });
    }

    const manifest = {
      generated_at: new Date().toISOString(),
      total_assets: manifestAssets.length,
      webp_settings: { max_edge_px: maxEdge, quality },
      products: state.refs.map((r) => ({
        model_code: r.modelCode,
        name: r.name,
        slug: r.slug,
      })),
      assets: manifestAssets,
    };

    const enc = new TextEncoder();
    files.push({
      path: 'asset-manifest.json',
      bytes: enc.encode(JSON.stringify(manifest, null, 2)),
    });
    files.push({
      path: 'seo-table.csv',
      bytes: enc.encode(buildCsv(manifestAssets)),
    });

    return { files, count: manifestAssets.length };
  }

  function uint8ToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  async function exportToLocalDirectory() {
    // Preferred: write directly via local Node.js server (works in ALL browsers + supports NAS mapped drives & UNC paths!)
    if (state.useLocalProxy) {
      const targetDir = els.exportTargetDir.value.trim();
      if (!targetDir) {
        alert('请先填写本地或 NAS 导出目标目录路径，例如 Z:\\sf6-output 或 \\\\192.168.1.10\\share\\sf6-output');
        els.exportTargetDir.focus();
        return;
      }
      saveSettings();

      try {
        els.btnExportDir.disabled = true;
        els.btnExportZip.disabled = true;

        const plan = computeExportPlan();
        const maxEdge = Math.max(400, parseInt(els.maxEdge.value, 10) || 1600);
        const quality = Math.min(0.98, Math.max(0.5, parseFloat(els.webpQuality.value) || 0.85));
        const toExport = state.items.filter((it) => plan.has(it.id));
        if (!toExport.length) throw new Error('没有可导出的已识别图片。');

        const manifestAssets = [];

        for (let i = 0; i < toExport.length; i++) {
          const item = toExport[i];
          const info = plan.get(item.id);
          els.progressText.textContent = `正在转换并写入 (${i + 1}/${toExport.length}): ${info.filename}`;

          const { blob, width, height } = await convertToWebPBlob(item.file || item.url, maxEdge, quality);
          const buf = new Uint8Array(await blob.arrayBuffer());

          const res = await fetch('/api/export-file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              targetDir,
              relPath: info.fullPath,
              base64Data: uint8ToBase64(buf),
              autoDedup: true,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            throw new Error(data.error || `写入 ${info.fullPath} 失败`);
          }

          manifestAssets.push({
            original_path: item.relPath,
            output_path: data.finalRelPath,
            filename: data.finalName,
            category_type: item.result.category_type,
            product_slug: item.result.matched_product_slug || null,
            scene: item.result.scene,
            title: item.result.title,
            alt_text: item.result.alt_text,
            visual_summary: item.result.visual_summary || '',
            tags: item.result.tags || [],
            recommended_pages: item.result.recommended_pages || [],
            suggested_usage: item.result.suggested_usage,
            width,
            height,
            size_kb: Math.round((buf.byteLength / 1024) * 10) / 10,
          });
        }

        els.progressText.textContent = '正在写入 asset-manifest.json 与 seo-table.csv...';
        const manifest = {
          generated_at: new Date().toISOString(),
          total_assets: manifestAssets.length,
          webp_settings: { max_edge_px: maxEdge, quality },
          products: state.refs.map((r) => ({
            model_code: r.modelCode,
            name: r.name,
            slug: r.slug,
          })),
          assets: manifestAssets,
        };

        const mRes = await fetch('/api/export-manifest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetDir, manifest }),
        });
        const mData = await mRes.json();
        if (!mRes.ok || !mData.ok) {
          throw new Error(mData.error || '写入清单失败');
        }

        // Record both exported and skipped items in processed-history.json so NAS scan auto-skips them next time
        const processedPaths = state.items
          .filter((it) => it.status === 'done' || it.skip)
          .map((it) => it.relPath);
        state.items.forEach((it) => {
          if (it.status === 'done' || it.skip) it.exported = true;
        });

        if (processedPaths.length > 0) {
          try {
            const pRes = await fetch('/api/mark-processed', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ targetDir, paths: processedPaths }),
            });
            const pData = await pRes.json();
            if (pRes.ok && pData.ok) {
              state.nasProcessed = pData.totalProcessed;
              updateNasStatusBox();
            }
          } catch (_) {}
        }

        const nextTip =
          state.nasQueue.length > 0
            ? `\n\n剩余待处理：${state.nasQueue.length} 张，点“加载下一批”即可继续！`
            : '';
        els.progressText.textContent = `导出完成！本次写入 ${manifestAssets.length} 张 WebP（目标目录累计 ${mData.totalAssets} 条记录）`;
        alert(
          `导出成功！\n\n目标目录：${mData.targetDir}\n本次导出：${manifestAssets.length} 张 WebP 图片（含已跳过项共记录 ${processedPaths.length} 条进度，下次自动跳过）\n已自动生成/更新：asset-manifest.json 与 seo-table.csv${nextTip}`
        );
      } catch (err) {
        alert(`导出失败：${err.message}`);
      } finally {
        updateButtons();
      }
      return;
    }

    // Fallback when opened via file:// without server.js
    if (typeof window.showDirectoryPicker !== 'function') {
      alert('请通过双击“启动工具.bat”启动本地服务来直接写入本地或 NAS 文件夹，或使用“打包下载 ZIP”。');
      return;
    }
    try {
      const rootHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      els.btnExportDir.disabled = true;
      els.btnExportZip.disabled = true;

      const { files, count } = await prepareExportEntries((msg) => {
        els.progressText.textContent = msg;
      });

      for (let i = 0; i < files.length; i++) {
        const entry = files[i];
        els.progressText.textContent = `正在写入磁盘 (${i + 1}/${files.length}): ${entry.path}`;
        const parts = entry.path.split('/');
        const fileName = parts.pop();
        let dir = rootHandle;
        for (const p of parts) {
          dir = await dir.getDirectoryHandle(p, { create: true });
        }
        const fileHandle = await dir.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(entry.bytes);
        await writable.close();
      }

      els.progressText.textContent = `导出完成！共导出 ${count} 张 WebP 图片 + asset-manifest.json + seo-table.csv`;
      alert(`导出成功！共写入 ${count} 张 WebP 图片及 SEO 清单。`);
    } catch (err) {
      if (err.name !== 'AbortError') {
        alert(`导出失败：${err.message}`);
      }
    } finally {
      updateButtons();
    }
  }

  // Zero-dependency Store-mode ZIP builder (WebP is already compressed!)
  function createZipBlob(entries) {
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      crcTable[n] = c >>> 0;
    }
    function crc32(bytes) {
      let c = 0xffffffff;
      for (let i = 0; i < bytes.length; i++) {
        c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
      }
      return (c ^ 0xffffffff) >>> 0;
    }

    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = enc.encode(entry.path);
      const data = entry.bytes;
      const crc = crc32(data);

      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // UTF-8
      lv.setUint16(8, 0, true); // Store
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, data);

      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + data.length;
    }

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
  }

  async function exportToZip() {
    try {
      els.btnExportDir.disabled = true;
      els.btnExportZip.disabled = true;
      const { files, count } = await prepareExportEntries((msg) => {
        els.progressText.textContent = msg;
      });
      els.progressText.textContent = '正在打包 ZIP...';
      const zipBlob = createZipBlob(files);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(zipBlob);
      const stamp = new Date().toISOString().slice(0, 10);
      a.download = `sf6-seo-assets-${stamp}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      els.progressText.textContent = `ZIP 已生成！包含 ${count} 张 WebP 图片 + asset-manifest.json + seo-table.csv`;
    } catch (err) {
      alert(`打包失败：${err.message}`);
    } finally {
      updateButtons();
    }
  }

  // ---------- Session Save / Restore ----------
  function saveSession() {
    const doneItems = state.items.filter((i) => i.status === 'done');
    const data = {
      saved_at: new Date().toISOString(),
      rawSourceDir: els.rawSourceDir?.value?.trim() || '',
      refs: state.refs.map((r) => ({
        filename: r.file?.name || '',
        modelCode: r.modelCode,
        name: r.name,
        slug: r.slug,
      })),
      resultsByPath: Object.fromEntries(
        doneItems.map((i) => [
          i.relPath,
          {
            result: i.result,
            skip: i.skip,
            absPath: i.absPath || null,
            name: i.name || i.file?.name || '',
            size: i.size || i.file?.size || 0,
          },
        ])
      ),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sf6-organizer-session-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }

  function findSavedRecord(resultsByPath, relPath, filename) {
    if (!resultsByPath) return null;
    const normRel = String(relPath || '').replace(/\\/g, '/');
    if (resultsByPath[normRel]) return resultsByPath[normRel];

    const entries = Object.entries(resultsByPath);
    // Match ignoring leading folder (e.g. "png/a.png" vs "a.png")
    for (const [k, v] of entries) {
      const nk = k.replace(/\\/g, '/');
      if (nk.endsWith('/' + normRel) || normRel.endsWith('/' + nk)) {
        return v;
      }
    }
    // Fallback: match by exact filename
    if (filename) {
      for (const [k, v] of entries) {
        const nk = k.replace(/\\/g, '/');
        const kName = nk.split('/').pop();
        if (kName === filename) return v;
      }
    }
    return null;
  }

  async function loadSessionFile(file) {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const savedMap = data.resultsByPath || {};
      const totalSaved = Object.keys(savedMap).length;
      if (totalSaved === 0) {
        alert('这个进度文件里没有已识别的记录。');
        return;
      }

      // If current list is empty, try auto-reconstructing from absPath or scanning NAS sourceDir!
      if (state.items.length === 0 && state.useLocalProxy) {
        const directEntries = Object.entries(savedMap).filter(([, v]) => v && v.absPath);
        if (directEntries.length > 0) {
          directEntries.forEach(([relPath, v]) => {
            state.items.push({
              id: `restored_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
              file: null,
              absPath: v.absPath,
              name: v.name || relPath.split('/').pop(),
              size: v.size || 0,
              relPath,
              url: `/api/local-image?path=${encodeURIComponent(v.absPath)}`,
              status: 'done',
              error: '',
              skip: Boolean(v.skip),
              exported: false,
              result: v.result,
            });
          });
          els.progressWrap.style.display = 'block';
          updateProgressUI();
          renderReviewList();
          updateButtons();
          alert(`已直接恢复 ${directEntries.length} 张素材的识别结果，可以直接导出！`);
          return;
        }

        const srcDir = (els.rawSourceDir?.value || data.rawSourceDir || '').trim();
        if (srcDir) {
          try {
            const res = await fetch('/api/scan-dir', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sourceDir: srcDir, targetDir: '' }),
            });
            const scan = await res.json();
            if (res.ok && scan.ok && Array.isArray(scan.pendingFiles)) {
              scan.pendingFiles.forEach((f) => {
                const saved = findSavedRecord(savedMap, f.relPath, f.name);
                if (saved && saved.result) {
                  state.items.push({
                    id: `restored_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
                    file: null,
                    absPath: f.absPath,
                    name: f.name,
                    size: f.size || 0,
                    relPath: f.relPath,
                    url: `/api/local-image?path=${encodeURIComponent(f.absPath)}`,
                    status: 'done',
                    error: '',
                    skip: Boolean(saved.skip),
                    exported: false,
                    result: saved.result,
                  });
                }
              });
              if (state.items.length > 0) {
                els.progressWrap.style.display = 'block';
                updateProgressUI();
                renderReviewList();
                updateButtons();
                alert(`已从 NAS 目录自动匹配并恢复 ${state.items.length} / ${totalSaved} 张素材的识别结果，现在可以直接导出！`);
                return;
              }
            }
          } catch (_) {}
        }
      }

      if (state.items.length === 0) {
        alert(`该进度文件包含 ${totalSaved} 条识别结果，但当前列表为空。\n\n请先在第 3 步“扫描 NAS 目录”或“手动选文件夹”导入这批原图，再点一次「恢复进度」即可全部秒恢复！`);
        return;
      }

      let matchedCount = 0;
      state.items.forEach((it) => {
        const saved = findSavedRecord(savedMap, it.relPath, it.name || it.file?.name);
        if (saved && saved.result) {
          it.result = saved.result;
          it.skip = Boolean(saved.skip);
          it.status = 'done';
          matchedCount++;
        }
      });

      updateProgressUI();
      renderReviewList();
      updateButtons();
      alert(`已成功恢复 ${matchedCount} / ${totalSaved} 张素材的识别结果！现在可以直接导出。`);
    } catch (err) {
      alert(`恢复进度失败：${err.message}`);
    }
  }

  // ---------- Modal & Helpers ----------
  function openModal(title, imgUrls) {
    els.modalTitle.textContent = title;
    els.modalBody.innerHTML = '';
    imgUrls.forEach((url) => {
      const img = document.createElement('img');
      img.src = url;
      els.modalBody.appendChild(img);
    });
    els.previewModal.classList.add('open');
  }

  function closeModal() {
    els.previewModal.classList.remove('open');
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function updateButtons() {
    const hasRefs = state.refs.length > 0;
    const hasItems = state.items.length > 0;
    const hasDone = state.items.some((i) => i.status === 'done' && !i.skip);
    const hasErr = state.items.some((i) => i.status === 'error');

    els.btnPreviewSheet.disabled = !hasRefs;
    els.btnClearRefs.disabled = !hasRefs || state.isRunning;
    els.btnStartAnalyze.disabled = !hasItems || state.isRunning;
    els.btnStopAnalyze.style.display = state.isRunning ? 'inline-flex' : 'none';
    els.btnRetryFailed.style.display = !state.isRunning && hasErr ? 'inline-flex' : 'none';
    els.btnExportDir.disabled = !hasDone || state.isRunning;
    els.btnExportZip.disabled = !hasDone || state.isRunning;
    els.btnLoadNextBatch.disabled = state.nasQueue.length === 0 || state.isRunning;
    els.btnClearItems.style.display = hasItems && !state.isRunning ? 'inline-flex' : 'none';
  }

  // ---------- Event Listeners ----------
  els.btnTestApi.addEventListener('click', async () => {
    saveSettings();
    els.btnTestApi.disabled = true;
    els.btnTestApi.textContent = '测试中...';
    try {
      const data = await callOpenAI({
        model: els.apiModel.value.trim() || 'gpt-4o-mini',
        messages: [{ role: 'user', content: 'Reply OK' }],
      });
      const reply = data?.choices?.[0]?.message?.content || 'OK';
      alert(`连接成功！模型返回：${reply}`);
    } catch (err) {
      alert(`连接失败：${err.message}`);
    } finally {
      els.btnTestApi.disabled = false;
      els.btnTestApi.textContent = '测试 API 连通性';
    }
  });

  els.btnAddRefFiles.addEventListener('click', () => els.inputRefFiles.click());
  els.btnAddRefFolder.addEventListener('click', () => els.inputRefFolder.click());
  els.inputRefFiles.addEventListener('change', (e) => {
    addReferenceFiles(e.target.files);
    e.target.value = '';
  });
  els.inputRefFolder.addEventListener('change', (e) => {
    addReferenceFiles(e.target.files);
    e.target.value = '';
  });

  els.btnPreviewSheet.addEventListener('click', async () => {
    const sheets = await buildContactSheets();
    openModal(`AI 看到的产品参考图鉴（共 ${sheets.length} 张）`, sheets);
  });

  els.btnClearRefs.addEventListener('click', () => {
    state.refs.forEach((r) => URL.revokeObjectURL(r.url));
    state.refs = [];
    state.contactSheetsCache = null;
    renderRefs();
    updateButtons();
  });

  els.btnSelectRawFolder.addEventListener('click', () => els.inputRawFolder.click());
  els.btnSelectRawFiles.addEventListener('click', () => els.inputRawFiles.click());
  els.btnScanNas.addEventListener('click', scanNasSource);
  els.btnLoadNextBatch.addEventListener('click', loadNextNasBatch);
  els.btnClearItems.addEventListener('click', () => {
    if (confirm('确定清空当前批次列表吗？（不影响 NAS 上的原图和已导出文件）')) {
      clearCurrentItems();
    }
  });
  els.inputRawFolder.addEventListener('change', (e) => {
    addRawFiles(e.target.files);
    e.target.value = '';
  });
  els.inputRawFiles.addEventListener('change', (e) => {
    addRawFiles(e.target.files);
    e.target.value = '';
  });

  els.btnStartAnalyze.addEventListener('click', () => {
    saveSettings();
    runBatchAnalyze(false);
  });
  els.btnStopAnalyze.addEventListener('click', () => {
    state.stopRequested = true;
    els.progressText.textContent = '正在等待当前请求完成后暂停...';
  });
  els.btnRetryFailed.addEventListener('click', () => runBatchAnalyze(true));

  els.filterTabs.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      els.filterTabs.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      state.currentFilter = tab.dataset.filter;
      renderReviewList();
    });
  });

  els.btnExportDir.addEventListener('click', exportToLocalDirectory);
  els.btnExportZip.addEventListener('click', exportToZip);
  els.btnSaveSession.addEventListener('click', saveSession);
  els.btnLoadSession.addEventListener('click', () => els.inputLoadSession.click());
  els.inputLoadSession.addEventListener('change', (e) => {
    if (e.target.files[0]) loadSessionFile(e.target.files[0]);
    e.target.value = '';
  });

  els.btnCloseModal.addEventListener('click', closeModal);
  els.previewModal.addEventListener('click', (e) => {
    if (e.target === els.previewModal) closeModal();
  });

  // Init
  loadSettings();
  detectServer();
  updateButtons();
})();
