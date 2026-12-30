const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { exec } = require('child_process');

const PORT = process.env.PORT || 3456;
const ROOT = __dirname;
const CONFIG_FILE = path.join(ROOT, 'config.json');

// Prevent single NAS/network glitch from crashing the entire local server
process.on('uncaughtException', (err) => {
  console.error('[Server Warning] Uncaught exception:', err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Server Warning] Unhandled rejection:', reason);
});

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function handleProxy(req, res) {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 50 * 1024 * 1024) {
      res.writeHead(413, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Payload too large' }));
      req.destroy();
    }
  });

  req.on('end', () => {
    try {
      const { targetUrl, apiKey, payload } = JSON.parse(body);
      if (!targetUrl || !apiKey || !payload) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Missing targetUrl, apiKey, or payload' }));
        return;
      }

      const parsedUrl = new URL(targetUrl);
      const isHttps = parsedUrl.protocol === 'https:';
      const client = isHttps ? https : http;
      const postData = JSON.stringify(payload);

      const proxyReq = client.request(
        {
          hostname: parsedUrl.hostname,
          port: parsedUrl.port || (isHttps ? 443 : 80),
          path: parsedUrl.pathname + parsedUrl.search,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            'Content-Length': Buffer.byteLength(postData),
          },
          timeout: 120000,
        },
        (proxyRes) => {
          const chunks = [];
          proxyRes.on('data', (d) => chunks.push(d));
          proxyRes.on('end', () => {
            const responseBuffer = Buffer.concat(chunks);
            res.writeHead(proxyRes.statusCode || 500, {
              'Content-Type': proxyRes.headers['content-type'] || 'application/json; charset=utf-8',
            });
            res.end(responseBuffer);
          });
        }
      );

      proxyReq.on('timeout', () => {
        proxyReq.destroy();
        res.writeHead(504, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Upstream API request timed out (120s)' }));
      });

      proxyReq.on('error', (err) => {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `Proxy error: ${err.message}` }));
      });

      proxyReq.write(postData);
      proxyReq.end();
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: `Invalid request: ${err.message}` }));
    }
  });
}

function readJsonBody(req, maxBytes = 50 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(new Error(`Invalid JSON: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function getUniqueFilePath(dirPath, filename) {
  const ext = path.extname(filename);
  const baseNoExt = filename.slice(0, -ext.length);
  // Strip trailing -01 style counter if present so we can increment cleanly
  const match = baseNoExt.match(/^(.*)-(\d{2,})$/);
  const prefix = match ? match[1] : baseNoExt;
  let seq = match ? parseInt(match[2], 10) : 1;

  let candidateName = filename;
  let fullPath = path.join(dirPath, candidateName);
  while (fs.existsSync(fullPath)) {
    seq += 1;
    candidateName = `${prefix}-${String(seq).padStart(2, '0')}${ext}`;
    fullPath = path.join(dirPath, candidateName);
  }
  return { filename: candidateName, fullPath };
}

async function handleExportFile(req, res) {
  try {
    const { targetDir, relPath, base64Data, autoDedup } = await readJsonBody(req, 60 * 1024 * 1024);
    if (!targetDir || !relPath || typeof base64Data !== 'string') {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '缺少 targetDir、relPath 或文件内容' }));
      return;
    }

    const cleanRoot = path.resolve(targetDir.trim());
    const relParts = relPath.replace(/\\/g, '/').split('/').filter((p) => p && p !== '.' && p !== '..');
    if (!relParts.length) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '无效的相对路径' }));
      return;
    }

    const origFileName = relParts.pop();
    const subDir = path.join(cleanRoot, ...relParts);
    fs.mkdirSync(subDir, { recursive: true });

    let finalName = origFileName;
    let finalFullPath = path.join(subDir, finalName);
    if (autoDedup) {
      const unique = getUniqueFilePath(subDir, origFileName);
      finalName = unique.filename;
      finalFullPath = unique.fullPath;
    }

    const buffer = Buffer.from(base64Data, 'base64');
    fs.writeFileSync(finalFullPath, buffer);

    const finalRelPath = [...relParts, finalName].join('/');
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, finalRelPath, finalName, fullPath: finalFullPath }));
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `写入失败: ${err.message}` }));
  }
}

function buildMarkdownKB(manifest) {
  const assets = manifest.assets || [];
  const lines = [
    `# SF6 OEM/ODM 视觉素材知识库 (AI Image Knowledge Base)`,
    ``,
    `> 更新时间: ${manifest.generated_at || new Date().toISOString()} | 总素材数: ${assets.length} 张`,
    `> 说明：本文件供建站 AI / 内容 AI 快速检索本地图片库。所有图片均为 WebP 格式（最大边 ≤ ${manifest.webp_settings?.max_edge_px || 1600}px）。`,
    ``,
  ];

  const groupLabels = {
    product: '1. 主力产品库 (products)',
    'other-products': '2. 未建主图/外购/配套产品 (other-products)',
    'field-service': '3. 现场服务与工程案例 (field-service)',
    'factory-oem': '4. 工厂与 OEM/ODM 制造实力 (factory-oem)',
    'company-trust': '5. 客户来访、展会与企业背书 (company-trust)',
    unmatched: '6. 未归类素材 (unmatched)',
  };

  const order = ['product', 'other-products', 'field-service', 'factory-oem', 'company-trust', 'unmatched'];
  for (const cat of order) {
    const list = assets.filter((a) => (a.category_type || 'unmatched') === cat);
    if (!list.length) continue;
    lines.push(`## ${groupLabels[cat] || cat} (${list.length} 张)`);
    lines.push('');
    for (const a of list) {
      const tags = Array.isArray(a.tags) ? a.tags.join(', ') : a.tags || '';
      const pages = Array.isArray(a.recommended_pages) ? a.recommended_pages.join(', ') : a.recommended_pages || '';
      const prodPart = a.product_slug ? ` | 产品: \`${a.product_slug}\`` : '';
      lines.push(`- **\`${a.output_path}\`**${prodPart} | 场景: \`${a.scene}\` | 尺寸: ${a.width || '?'}x${a.height || '?'}`);
      if (a.title) lines.push(`  - Title: ${a.title}`);
      if (a.alt_text) lines.push(`  - Alt: ${a.alt_text}`);
      if (a.visual_summary) lines.push(`  - 画面描述: ${a.visual_summary}`);
      if (tags) lines.push(`  - Tags: ${tags}`);
      if (pages) lines.push(`  - 适用页面: ${pages}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

async function handleExportManifest(req, res) {
  try {
    const { targetDir, manifest } = await readJsonBody(req, 30 * 1024 * 1024);
    if (!targetDir || !manifest) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '缺少 targetDir 或 manifest' }));
      return;
    }

    const cleanRoot = path.resolve(targetDir.trim());
    fs.mkdirSync(cleanRoot, { recursive: true });

    const manifestPath = path.join(cleanRoot, 'asset-manifest.json');
    let mergedManifest = manifest;

    // If an existing asset-manifest.json is present, merge assets so multi-batch exports keep history
    if (fs.existsSync(manifestPath)) {
      try {
        const oldData = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (Array.isArray(oldData.assets)) {
          const byOutput = new Map();
          oldData.assets.forEach((a) => byOutput.set(a.output_path, a));
          (manifest.assets || []).forEach((a) => byOutput.set(a.output_path, a));
          const mergedAssets = Array.from(byOutput.values());
          mergedManifest = {
            ...manifest,
            total_assets: mergedAssets.length,
            assets: mergedAssets,
          };
        }
      } catch (_) {}
    }

    fs.writeFileSync(manifestPath, JSON.stringify(mergedManifest, null, 2), 'utf8');
    fs.writeFileSync(path.join(cleanRoot, 'IMAGE-KB.md'), buildMarkdownKB(mergedManifest), 'utf8');

    // Rebuild CSV from mergedManifest so CSV always matches asset-manifest.json
    const headers = [
      'original_path',
      'output_path',
      'filename',
      'category_type',
      'product_slug',
      'scene',
      'title',
      'alt_text',
      'visual_summary',
      'tags',
      'recommended_pages',
      'suggested_usage',
      'width',
      'height',
      'size_kb',
    ];
    const esc = (v) => {
      const val = Array.isArray(v) ? v.join('; ') : v;
      return `"${String(val ?? '').replace(/"/g, '""')}"`;
    };
    const csvLines = [headers.join(',')];
    (mergedManifest.assets || []).forEach((r) => {
      csvLines.push(headers.map((h) => esc(r[h])).join(','));
    });
    const finalCsv = '\uFEFF' + csvLines.join('\r\n');
    fs.writeFileSync(path.join(cleanRoot, 'seo-table.csv'), finalCsv, 'utf8');

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, totalAssets: mergedManifest.total_assets, targetDir: cleanRoot }));
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `写入清单失败: ${err.message}` }));
  }
}

const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif', '.avif']);

function walkImagesRecursive(rootDir, currentDir, results) {
  let entries;
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch (_) {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === '@eaDir' || entry.name === '#recycle') continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkImagesRecursive(rootDir, fullPath, results);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (IMAGE_EXTS.has(ext)) {
        let size = 0;
        try {
          size = fs.statSync(fullPath).size;
        } catch (_) {}
        const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
        results.push({ relPath, absPath: fullPath, name: entry.name, size });
      }
    }
  }
}

function loadProcessedSet(targetDir) {
  const set = new Set();
  if (!targetDir) return set;
  const cleanRoot = path.resolve(targetDir.trim());

  const manifestPath = path.join(cleanRoot, 'asset-manifest.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (Array.isArray(data.assets)) {
        data.assets.forEach((a) => {
          if (a.original_path) set.add(String(a.original_path).replace(/\\/g, '/'));
        });
      }
    } catch (_) {}
  }

  const historyPath = path.join(cleanRoot, 'processed-history.json');
  if (fs.existsSync(historyPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
      if (Array.isArray(data.processed)) {
        data.processed.forEach((p) => set.add(String(p).replace(/\\/g, '/')));
      }
    } catch (_) {}
  }
  return set;
}

async function handleScanDir(req, res) {
  try {
    const { sourceDir, targetDir } = await readJsonBody(req, 1024 * 1024);
    if (!sourceDir || !sourceDir.trim()) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '请先填写 NAS 或本地素材源目录路径' }));
      return;
    }

    const cleanSource = path.resolve(sourceDir.trim());
    if (!fs.existsSync(cleanSource)) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: `找不到目录：${cleanSource}` }));
      return;
    }

    const allImages = [];
    walkImagesRecursive(cleanSource, cleanSource, allImages);
    allImages.sort((a, b) => a.relPath.localeCompare(b.relPath));

    const processedSet = loadProcessedSet(targetDir);
    const pendingFiles = allImages.filter((img) => !processedSet.has(img.relPath));

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: true,
        sourceDir: cleanSource,
        total: allImages.length,
        processedCount: allImages.length - pendingFiles.length,
        pendingCount: pendingFiles.length,
        pendingFiles,
      })
    );
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `扫描失败: ${err.message}` }));
  }
}

async function handleMarkProcessed(req, res) {
  try {
    const { targetDir, paths } = await readJsonBody(req, 10 * 1024 * 1024);
    if (!targetDir || !Array.isArray(paths)) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: '缺少 targetDir 或 paths' }));
      return;
    }
    const cleanRoot = path.resolve(targetDir.trim());
    fs.mkdirSync(cleanRoot, { recursive: true });
    const historyPath = path.join(cleanRoot, 'processed-history.json');

    const set = loadProcessedSet(cleanRoot);
    paths.forEach((p) => {
      if (p) set.add(String(p).replace(/\\/g, '/'));
    });

    const payload = {
      updated_at: new Date().toISOString(),
      total_processed: set.size,
      processed: Array.from(set),
    };
    fs.writeFileSync(historyPath, JSON.stringify(payload, null, 2), 'utf8');

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, totalProcessed: set.size }));
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: `记录进度失败: ${err.message}` }));
  }
}

function handleLocalImage(req, res) {
  try {
    const parsed = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const imgPath = parsed.searchParams.get('path');
    if (!imgPath || !fs.existsSync(imgPath)) {
      res.writeHead(404);
      res.end('Image not found');
      return;
    }
    const ext = path.extname(imgPath).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) {
      res.writeHead(403);
      res.end('Not an image');
      return;
    }
    const mimeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.bmp': 'image/bmp',
      '.gif': 'image/gif',
      '.avif': 'image/avif',
    };
    res.writeHead(200, {
      'Content-Type': mimeMap[ext] || 'application/octet-stream',
      'Cache-Control': 'private, max-age=3600',
    });
    const stream = fs.createReadStream(imgPath);
    stream.on('error', (err) => {
      console.error(`[Image Read Error] ${imgPath}: ${err.message}`);
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      if (!res.writableEnded) {
        res.end('NAS read error');
      }
    });
    res.on('close', () => {
      if (!stream.destroyed) stream.destroy();
    });
    stream.pipe(res);
  } catch (err) {
    res.writeHead(500);
    res.end(err.message);
  }
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && urlPath === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, mode: 'local-server', defaultOutputDir: path.join(ROOT, 'output') }));
    return;
  }

  if (req.method === 'GET' && urlPath === '/api/config') {
    try {
      const cfg = fs.existsSync(CONFIG_FILE) ? JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : {};
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, config: cfg }));
    } catch (err) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, config: {} }));
    }
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/config') {
    readJsonBody(req, 1024 * 1024)
      .then((cfg) => {
        fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true }));
      })
      .catch((err) => {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message }));
      });
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/openai-proxy') {
    handleProxy(req, res);
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/export-file') {
    handleExportFile(req, res);
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/export-manifest') {
    handleExportManifest(req, res);
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/scan-dir') {
    handleScanDir(req, res);
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/mark-processed') {
    handleMarkProcessed(req, res);
    return;
  }

  if (req.method === 'GET' && urlPath === '/api/local-image') {
    handleLocalImage(req, res);
    return;
  }

  const safePath = path.normalize(urlPath === '/' ? '/index.html' : urlPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.join(ROOT, safePath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log(`\n================================================`);
  console.log(`  SF6 OEM/ODM 产品图片智能整理工具已启动`);
  console.log(`  当前目录: ${ROOT}`);
  console.log(`  访问地址: ${url}`);
  console.log(`  按 Ctrl+C 可关闭服务`);
  console.log(`================================================\n`);
  if (process.env.NO_OPEN !== '1') {
    exec(`start "" "${url}"`);
  }
});
