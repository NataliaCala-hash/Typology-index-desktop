const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

let mainWindow = null;

function resolvePythonExecutable() {
  // 1. Explicit environment variable override (highest priority)
  if (process.env.TYPOLOGY_PYTHON && fs.existsSync(process.env.TYPOLOGY_PYTHON)) {
    return process.env.TYPOLOGY_PYTHON;
  }

  // 2. Project-local .venv in the repository root
  const repoRoot = app.getAppPath().replace(/[\\/]resources[\\/]app\.asar([\\/].*)?$/, '');
  const localVenv = path.join(repoRoot, '.venv', 'Scripts', 'python.exe');
  if (fs.existsSync(localVenv)) {
    return localVenv;
  }

  // 3. Dedicated Conda environment (typology-tts)
  const userProfile = process.env.USERPROFILE || '';
  const candidates = [
    path.join(userProfile, 'miniconda3', 'envs', 'typology-tts', 'python.exe'),
    path.join(userProfile, 'anaconda3', 'envs', 'typology-tts', 'python.exe'),
    'C:\\ProgramData\\miniconda3\\envs\\typology-tts\\python.exe'
  ];

  for (const exePath of candidates) {
    if (exePath && fs.existsSync(exePath)) {
      return exePath;
    }
  }

  // 4. Fallback to PATH
  return 'python';
}

function resolveTtsScriptPath() {
  const appPath = app.getAppPath();
  const unpackedFromAsar = appPath.replace('app.asar', 'app.asar.unpacked');

  const candidates = [
    path.join(unpackedFromAsar, 'scripts', 'tts_generate.py'),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'scripts', 'tts_generate.py'),
    path.join(process.resourcesPath || '', 'scripts', 'tts_generate.py'),
    path.join(appPath, 'scripts', 'tts_generate.py'),
    path.join(process.cwd(), 'scripts', 'tts_generate.py')
  ];

  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return candidates[0];
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 880,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'web', 'index.html'));
}

ipcMain.handle('tts:synthesize', async (_event, payload = {}) => {
  const { text, lang, voice } = payload;
  const scriptPath = resolveTtsScriptPath();
  const pythonExe = resolvePythonExecutable();
  const cacheDir = path.join(app.getPath('userData'), 'tts_cache');

  return new Promise((resolve) => {
    const child = execFile(
      pythonExe,
      [scriptPath, '--stdin-json'],
      {
        timeout: 30000,
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
      },
      (err, stdout, stderr) => {
        if (err) {
          resolve({
            ok: false,
            error: (stderr && stderr.trim()) || (stdout && stdout.trim()) || err.message || 'TTS execution failed'
          });
          return;
        }
        try {
          const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
          const lastLine = lines[lines.length - 1] || '{}';
          resolve(JSON.parse(lastLine));
        } catch (parseErr) {
          resolve({ ok: false, error: `Invalid TTS output: ${parseErr.message}` });
        }
      }
    );

    if (child.stdin) {
      child.stdin.write(
        JSON.stringify({
          text: String(text || ''),
          lang: String(lang || 'fr'),
          voice: String(voice || ''),
          cacheDir
        }),
        'utf8'
      );
      child.stdin.end();
    }
  });
});

ipcMain.handle('file:export', async (_event, { defaultName, content, isBase64 }) => {
  const win = BrowserWindow.getFocusedWindow() || mainWindow;
  const { filePath, canceled } = await dialog.showSaveDialog(win, {
    defaultPath: defaultName || 'export.txt'
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  if (isBase64) {
    fs.writeFileSync(filePath, Buffer.from(String(content || ''), 'base64'));
  } else {
    fs.writeFileSync(filePath, String(content || ''), 'utf8');
  }
  return { ok: true, filePath };
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});