const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { execFile, spawn } = require('child_process');

// Prevent Chromium GPU compositor freeze on Windows
app.disableHardwareAcceleration();

const PREFERRED_PORT = 48921;
let activePort = PREFERRED_PORT;
let mainWindow = null;

function resolveWebDir() {
  const baseWeb = path.join(__dirname, 'web');
  if (fs.existsSync(path.join(baseWeb, 'index.html'))) {
    return baseWeb;
  }
  if (fs.existsSync(baseWeb)) {
    for (const entry of fs.readdirSync(baseWeb)) {
      const candidate = path.join(baseWeb, entry);
      if (fs.statSync(candidate).isDirectory() && fs.existsSync(path.join(candidate, 'index.html'))) {
        return candidate;
      }
    }
  }
  return baseWeb;
}

const WEB_DIR = resolveWebDir();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.ttl': 'text/turtle; charset=utf-8',
  '.wasm': 'application/wasm',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.pdf': 'application/pdf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

function getDataRoot() {
  const dir = path.join(app.getPath('userData'), 'TypologyIndexData');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getSubDir(name) {
  const dir = path.join(getDataRoot(), name);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getLibraryFile() {
  return path.join(getDataRoot(), 'library_v2.json');
}

function readLibraryFromDisk() {
  const file = getLibraryFile();
  const defaultState = {
    version: 2,
    papers: [],
    projects: [],
    conlangs: [],
    courses: [],
    ontologies: [],
    customFonts: [],
    shortcuts: [],
    symbolSets: []
  };

  let state = defaultState;
  if (fs.existsSync(file)) {
    try {
      state = { ...defaultState, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    } catch {
      state = defaultState;
    }
  }

  const deletedIds = new Set(Array.isArray(state.deletedPaperIds) ? state.deletedPaperIds : []);
  state.papers = state.papers.filter((p) => p && !deletedIds.has(p.id));

  const papersDir = getSubDir('scholar_papers');
  const existingIds = new Set(state.papers.map((p) => p.id));
  for (const fname of fs.readdirSync(papersDir)) {
    if (!fname.endsWith('.json')) continue;
    try {
      const rec = JSON.parse(fs.readFileSync(path.join(papersDir, fname), 'utf8'));
      if (deletedIds.has(rec.id)) {
        try { fs.unlinkSync(path.join(papersDir, fname)); } catch {}
        continue;
      }
      if (!existingIds.has(rec.id)) {
        state.papers.unshift(rec);
        existingIds.add(rec.id);
      }
    } catch {}
  }

  return state;
}

function writeLibraryToDisk(state) {
  const file = getLibraryFile();
  const tmpFile = `${file}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpFile, file);
  return { ok: true, savedAt: new Date().toISOString() };
}

function deletePaperPermanently(paperId) {
  if (!paperId) return { ok: false, error: 'Missing paperId' };
  const safeId = path.basename(String(paperId));
  const papersDir = getSubDir('scholar_papers');

  // 1. Delete standalone JSON and PDF files in scholar_papers/
  const jsonFile = path.join(papersDir, `${safeId}.json`);
  const pdfFile = path.join(papersDir, `${safeId}.pdf`);
  try { if (fs.existsSync(jsonFile)) fs.unlinkSync(jsonFile); } catch {}
  try { if (fs.existsSync(pdfFile)) fs.unlinkSync(pdfFile); } catch {}

  // 2. Also clean up any matching files if pdfPath used a different filename
  const state = readLibraryFromDisk();
  const target = state.papers.find((p) => p.id === paperId);
  if (target?.pdfPath && fs.existsSync(target.pdfPath)) {
    try { fs.unlinkSync(target.pdfPath); } catch {}
  }

  // 3. Remove from library_v2.json and record tombstone ID so it can never re-import
  state.papers = state.papers.filter((p) => p.id !== paperId);
  const deletedSet = new Set(Array.isArray(state.deletedPaperIds) ? state.deletedPaperIds : []);
  deletedSet.add(paperId);
  state.deletedPaperIds = [...deletedSet];

  writeLibraryToDisk(state);
  return { ok: true, id: paperId };
}

function detectLocalRInstallation() {
  const candidatesR = [];
  const candidatesRStudio = [];

  if (process.platform === 'win32') {
    const progFiles = [
      process.env['ProgramFiles'] || 'C:\\Program Files',
      process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    ];
    for (const base of progFiles) {
      const rRoot = path.join(base, 'R');
      if (fs.existsSync(rRoot)) {
        const versions = fs.readdirSync(rRoot).sort().reverse();
        for (const v of versions) {
          candidatesR.push(path.join(rRoot, v, 'bin', 'x64', 'Rscript.exe'));
          candidatesR.push(path.join(rRoot, v, 'bin', 'Rscript.exe'));
        }
      }
      candidatesRStudio.push(path.join(base, 'RStudio', 'rstudio.exe'));
      candidatesRStudio.push(path.join(base, 'RStudio', 'bin', 'rstudio.exe'));
    }
  } else if (process.platform === 'darwin') {
    candidatesR.push(
      '/usr/local/bin/Rscript',
      '/opt/homebrew/bin/Rscript',
      '/Library/Frameworks/R.framework/Resources/bin/Rscript'
    );
    candidatesRStudio.push('/Applications/RStudio.app/Contents/MacOS/RStudio');
  } else {
    candidatesR.push('/usr/bin/Rscript', '/usr/local/bin/Rscript');
    candidatesRStudio.push('/usr/bin/rstudio', '/usr/local/bin/rstudio');
  }

  const rscriptPath = candidatesR.find((p) => fs.existsSync(p)) || null;
  const rstudioPath = candidatesRStudio.find((p) => fs.existsSync(p)) || null;

  return {
    hasR: Boolean(rscriptPath),
    hasRStudio: Boolean(rstudioPath),
    rscriptPath,
    rstudioPath
  };
}

function startLocalServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
      }

      if (req.method === 'POST' && req.url === '/api/ingest-paper') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
          if (body.length > 150 * 1024 * 1024) req.destroy();
        });
        req.on('end', () => {
          try {
            const data = JSON.parse(body);
            const papersDir = getSubDir('scholar_papers');
            const safeSlug = (data.title || 'paper')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 60);
            const timestamp = Date.now();
            const record = {
              id: `${timestamp}-${safeSlug}`,
              title: data.title || 'Untitled Paper',
              authors: data.authors || '',
              publication: data.publication || '',
              snippet: data.snippet || '',
              scholarUrl: data.scholarUrl || '',
              pdfUrl: data.pdfUrl || '',
              savedAt: new Date().toISOString(),
              pdfPath: null,
              highlights: []
            };

            if (data.pdfBase64) {
              const pdfFullPath = path.join(papersDir, `${record.id}.pdf`);
              fs.writeFileSync(pdfFullPath, Buffer.from(data.pdfBase64, 'base64'));
              record.pdfPath = pdfFullPath;
            }

            fs.writeFileSync(path.join(papersDir, `${record.id}.json`), JSON.stringify(record, null, 2));

            const lib = readLibraryFromDisk();
            if (!lib.papers.some((p) => p.id === record.id)) {
              lib.papers.unshift(record);
              writeLibraryToDisk(lib);
            }

            if (mainWindow && !mainWindow.isDestroyed()) {
              if (mainWindow.isMinimized()) mainWindow.restore();
              mainWindow.focus();
              mainWindow.webContents.send('paper-ingested', record);
            }

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, id: record.id, pdfSaved: Boolean(record.pdfPath) }));
          } catch (err) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: err.message }));
          }
        });
        return;
      }

      if (req.url.startsWith('/user-files/')) {
        const rel = decodeURIComponent(req.url.replace('/user-files/', ''));
        const target = path.join(getDataRoot(), rel);
        if (!target.startsWith(getDataRoot()) || !fs.existsSync(target)) {
          res.writeHead(404);
          return res.end('Not found');
        }
        const ext = path.extname(target).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        return fs.createReadStream(target).pipe(res);
      }

      const reqPath = decodeURIComponent(req.url.split('?')[0]);
      const filePath = path.join(WEB_DIR, reqPath === '/' ? 'index.html' : reqPath);
      if (!filePath.startsWith(WEB_DIR)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          return res.end(`Not found: ${reqPath}`);
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
        });
        res.end(content);
      });
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        server.listen(0, '127.0.0.1', () => {
          activePort = server.address().port;
          resolve(activePort);
        });
      } else {
        reject(err);
      }
    });

    server.listen(PREFERRED_PORT, '127.0.0.1', () => {
      activePort = server.address().port;
      resolve(activePort);
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    title: 'Typology Index Studio',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    console.error(`Failed to load window (${errorCode}): ${errorDescription}`);
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadURL(`http://127.0.0.1:${activePort}/`);
      }
    }, 300);
  });

  mainWindow.loadURL(`http://127.0.0.1:${activePort}/`);
}

ipcMain.handle('library:load', () => readLibraryFromDisk());
ipcMain.handle('library:save', (_e, state) => writeLibraryToDisk(state));
ipcMain.handle('library:delete-paper', (_e, paperId) => deletePaperPermanently(paperId));

ipcMain.handle('library:save-attachment', (_e, { folder, filename, base64 }) => {
  const dir = getSubDir(folder || 'attachments');
  const safeName = `${Date.now()}-${filename.replace(/[^a-zA-Z0-9._-]+/g, '_')}`;
  const fullPath = path.join(dir, safeName);
  fs.writeFileSync(fullPath, Buffer.from(base64, 'base64'));
  return {
    ok: true,
    path: fullPath,
    url: `http://127.0.0.1:${activePort}/user-files/${encodeURIComponent(folder || 'attachments')}/${encodeURIComponent(safeName)}`
  };
});

ipcMain.handle('dialog:export-file', async (_e, { defaultName, content, isBase64 }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName
  });
  if (canceled || !filePath) return { ok: false };
  fs.writeFileSync(filePath, isBase64 ? Buffer.from(content, 'base64') : content, isBase64 ? undefined : 'utf8');
  return { ok: true, filePath };
});

ipcMain.handle('get-saved-papers', () => readLibraryFromDisk().papers);
ipcMain.handle('r:detect', () => detectLocalRInstallation());

ipcMain.handle('r:run', (_e, code) => {
  return new Promise((resolve) => {
    const info = detectLocalRInstallation();
    if (!info.hasR) {
      return resolve({ ok: false, stderr: 'Local R installation (Rscript) not found.' });
    }
    const tmpScript = path.join(getSubDir('r_scripts'), `run_${Date.now()}.R`);
    fs.writeFileSync(tmpScript, code, 'utf8');
    execFile(info.rscriptPath, ['--vanilla', tmpScript], { timeout: 60000 }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        stdout: stdout || '',
        stderr: stderr || (err ? err.message : '')
      });
    });
  });
});

ipcMain.handle('r:open-rstudio', (_e, { code, filename }) => {
  const info = detectLocalRInstallation();
  if (!info.hasRStudio) {
    return { ok: false, error: 'RStudio was not detected on this computer.' };
  }
  const scriptPath = path.join(getSubDir('r_scripts'), filename || `typology_analysis_${Date.now()}.R`);
  fs.writeFileSync(scriptPath, code || '# Typology Index R Workspace\n', 'utf8');
  const child = spawn(info.rstudioPath, [scriptPath], { detached: true, stdio: 'ignore' });
  child.unref();
  return { ok: true, scriptPath };
});

app.whenReady().then(async () => {
  await startLocalServer();
  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});