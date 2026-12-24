const path = require("path");
const { app, BrowserWindow, session, shell } = require("electron");

const CONTROL_URL = "https://shanwari-website-dev.pages.dev/control/";
const ALLOWED_HOSTS = new Set([
  "shanwari-website-dev.pages.dev",
  "paupisuqegnbysxmuhgq.supabase.co",
]);

function createWindow() {
  const deskSession = session.fromPartition("persist:shinwari-desk");

  // Clear stale HTTP cache on boot so new Cloudflare Pages deploys always load immediately
  // (keeps localStorage login session intact inside persist:shinwari-desk)
  deskSession.clearCache().catch(() => {});

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: "Shinwari Hotel Desk",
    icon: path.join(__dirname, "icon.png"),
    backgroundColor: "#0e1116",
    autoHideMenuBar: true,
    webPreferences: {
      session: deskSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Enable F5 / Ctrl+R / Ctrl+Shift+R hard reload shortcuts inside the Desktop app
  win.webContents.on("before-input-event", (event, input) => {
    const isReload =
      input.key === "F5" ||
      ((input.control || input.meta) && input.key.toLowerCase() === "r");
    if (isReload) {
      event.preventDefault();
      if (input.shift) {
        deskSession.clearCache().finally(() => win.webContents.reloadIgnoringCache());
      } else {
        win.webContents.reloadIgnoringCache();
      }
    }
  });

  win.webContents.on("will-navigate", (event, url) => {
    try {
      const host = new URL(url).hostname;
      if (!ALLOWED_HOSTS.has(host)) {
        event.preventDefault();
        shell.openExternal(url);
      }
    } catch {
      event.preventDefault();
    }
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const host = new URL(url).hostname;
      if (ALLOWED_HOSTS.has(host)) {
        return { action: "allow" };
      }
    } catch {
      // ignore
    }
    shell.openExternal(url);
    return { action: "deny" };
  });

  win.loadURL(CONTROL_URL, {
    extraHeaders: "pragma: no-cache\nCache-Control: no-cache\n",
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
