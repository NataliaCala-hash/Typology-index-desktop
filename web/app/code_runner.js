// web/app/code_runner.js
// Independent Python (Pyodide) & Local R / RStudio Execution + Separate Environment/Library Loaders
window.CodeRunner = (() => {
  let pyodideInstance = null;
  let pyLoadingPromise = null;
  const loadedPyPackages = new Set(['sys', 'math', 'json', 're', 'collections']);
  const loadedRLibraries = new Set(['base', 'stats', 'utils']);

  async function ensurePyodide(statusCallback) {
    if (pyodideInstance) return pyodideInstance;
    if (pyLoadingPromise) return pyLoadingPromise;

    pyLoadingPromise = (async () => {
      if (statusCallback) statusCallback('Loading local Pyodide WebAssembly runtime...');
      if (!window.loadPyodide) {
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'py/pyodide.js';
          s.onload = resolve;
          s.onerror = () => reject(new Error('Could not load py/pyodide.js from local bundle.'));
          document.head.appendChild(s);
        });
      }
      pyodideInstance = await window.loadPyodide({ indexURL: 'py/' });
      if (statusCallback) statusCallback('Pyodide Python runtime ready.');
      return pyodideInstance;
    })();

    return pyLoadingPromise;
  }

  async function loadPythonPackages(pkgListStr, statusCallback) {
    const pkgs = (pkgListStr || '')
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!pkgs.length) return { ok: false, message: 'Enter at least one Python package name.' };

    try {
      const py = await ensurePyodide(statusCallback);
      if (statusCallback) statusCallback(`Loading Python packages: ${pkgs.join(', ')}...`);
      await py.loadPackage(pkgs);
      pkgs.forEach((p) => loadedPyPackages.add(p));
      return {
        ok: true,
        message: `Loaded Python packages: ${[...loadedPyPackages].join(', ')}`
      };
    } catch (err) {
      return { ok: false, message: `Python package load failed: ${err.message}` };
    }
  }

  async function runPython(code, statusCallback) {
    try {
      const py = await ensurePyodide(statusCallback);
      // Capture stdout & stderr cleanly per execution
      py.runPython(`
import sys, io
_typology_stdout = io.StringIO()
_typology_stderr = io.StringIO()
_old_out, _old_err = sys.stdout, sys.stderr
sys.stdout, sys.stderr = _typology_stdout, _typology_stderr
`);
      let lastVal;
      try {
        lastVal = await py.runPythonAsync(code);
      } finally {
        py.runPython(`sys.stdout, sys.stderr = _old_out, _old_err`);
      }

      const stdout = py.runPython(`_typology_stdout.getvalue()`);
      const stderr = py.runPython(`_typology_stderr.getvalue()`);
      const parts = [];
      if (stdout) parts.push(stdout.trimEnd());
      if (lastVal !== undefined && lastVal !== null && String(lastVal) !== 'None') {
        parts.push(`Out: ${String(lastVal)}`);
      }
      if (stderr) parts.push(`[stderr]\n${stderr.trimEnd()}`);

      return {
        ok: !stderr,
        output: parts.length ? parts.join('\n') : '(Python executed successfully — no stdout produced)'
      };
    } catch (err) {
      return { ok: false, output: `Python Traceback:\n${err.message}` };
    }
  }

  async function loadRLibraries(libListStr) {
    const libs = (libListStr || '')
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!libs.length) return { ok: false, message: 'Enter at least one R package name.' };
    if (!window.typologyDesktop?.runRScript) {
      return { ok: false, message: 'Desktop R bridge unavailable.' };
    }

    const rCheck = libs.map((l) => `library(${l})`).join('\n');
    const res = await window.typologyDesktop.runRScript(`${rCheck}\ncat("LOADED_OK\\n")`);
    if (res.ok && res.stdout.includes('LOADED_OK')) {
      libs.forEach((l) => loadedRLibraries.add(l));
      return { ok: true, message: `Verified & loaded R libraries: ${[...loadedRLibraries].join(', ')}` };
    }
    return { ok: false, message: `R library error:\n${res.stderr || res.stdout}` };
  }

  async function runR(code) {
    if (!window.typologyDesktop?.runRScript) {
      return { ok: false, output: 'Local R bridge is only available inside the desktop app.' };
    }
    // Prepend already-loaded session libraries automatically
    const preload = [...loadedRLibraries]
      .filter((l) => !['base', 'stats', 'utils'].includes(l))
      .map((l) => `suppressPackageStartupMessages(library(${l}))`)
      .join('\n');
    const fullScript = preload ? `${preload}\n${code}` : code;
    const res = await window.typologyDesktop.runRScript(fullScript);

    const outParts = [];
    if (res.stdout && res.stdout.trim()) outParts.push(res.stdout.trimEnd());
    if (res.stderr && res.stderr.trim()) outParts.push(`[R messages / stderr]\n${res.stderr.trimEnd()}`);

    return {
      ok: res.ok,
      output: outParts.length ? outParts.join('\n') : '(R executed successfully — no console output)'
    };
  }

  return {
    runPython,
    loadPythonPackages,
    getLoadedPyPackages: () => [...loadedPyPackages],
    runR,
    loadRLibraries,
    getLoadedRLibraries: () => [...loadedRLibraries]
  };
})();