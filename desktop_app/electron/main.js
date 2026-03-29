const { app, BrowserWindow } = require("electron");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

let mainWindow = null;
let apiProcess = null;
let rendererLogPath = null;

function repoRoot() {
  return path.resolve(__dirname, "..", "..");
}

function apiPythonPath() {
  return path.join(repoRoot(), ".venv", "Scripts", "python.exe");
}

function preferredRunsRoot() {
  const candidate = path.join(repoRoot(), "outputs", "runs_first10_reportllm_relaxed_v1");
  if (fs.existsSync(candidate)) {
    return candidate;
  }
  return path.join(repoRoot(), "outputs", "runs");
}

function appendRendererLog(message) {
  if (!rendererLogPath) {
    return;
  }
  fs.appendFileSync(rendererLogPath, `${new Date().toISOString()} ${message}\n`);
}

function isApiReachable() {
  return new Promise((resolve) => {
    const req = http.get("http://127.0.0.1:8000/health", (res) => {
      resolve(res.statusCode === 200);
      res.resume();
    });

    req.on("error", () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

function startBackendIfAvailable() {
  const pythonExe = apiPythonPath();
  if (!fs.existsSync(pythonExe)) {
    return;
  }

  const logsDir = path.join(repoRoot(), "tmp");
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }
  const out = fs.openSync(path.join(logsDir, "desktop_api_stdout.log"), "a");
  const err = fs.openSync(path.join(logsDir, "desktop_api_stderr.log"), "a");

  apiProcess = spawn(
    pythonExe,
    ["-m", "uvicorn", "ai_assistant.api.main:app", "--host", "127.0.0.1", "--port", "8000"],
    {
      cwd: repoRoot(),
      windowsHide: true,
      env: {
        ...process.env,
        AI_CONTEXTS_ROOT: path.join(repoRoot(), "outputs", "cases"),
        AI_RUNS_ROOT: preferredRunsRoot()
      },
      stdio: ["ignore", out, err]
    }
  );

  apiProcess.on("exit", () => {
    apiProcess = null;
  });
}

function createWindow() {
  const logsDir = path.join(repoRoot(), "tmp");
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }
  rendererLogPath = path.join(logsDir, "desktop_renderer.log");

  mainWindow = new BrowserWindow({
    show: false,
    width: 1560,
    height: 980,
    minWidth: 1360,
    minHeight: 860,
    backgroundColor: "#0b1220",
    title: "NeuroLens Clinical Workspace",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.webContents.on("did-fail-load", (_event, code, desc) => {
    appendRendererLog(`did-fail-load code=${code} desc=${desc}`);
  });
  mainWindow.webContents.on("console-message", (_event, level, message, line, sourceId) => {
    appendRendererLog(`console level=${level} line=${line} source=${sourceId} message=${message}`);
  });
  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    appendRendererLog(`render-process-gone reason=${details.reason} exitCode=${details.exitCode}`);
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
    mainWindow.focus();
  });
}

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const reachable = await isApiReachable();
  if (!reachable) {
    startBackendIfAvailable();
  }
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  if (apiProcess && !apiProcess.killed) {
    apiProcess.kill();
  }
});
