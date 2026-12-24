const { app, BrowserWindow, session, shell } = require("electron");

const CONTROL_URL = "https://shanwari-website-dev.pages.dev/control/";
const ALLOWED_HOSTS = new Set([
  "shanwari-website-dev.pages.dev",
  "paupisuqegnbysxmuhgq.supabase.co",
]);

function createWindow() {
  // Persistent single-device session: receptionist logs in ONCE on this desk PC/Mac
  const deskSession = session.fromPartition("persist:shinwari-desk");

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: "Shinwari Hotel — Reception & Command Desk",
    backgroundColor: "#0e1116",
    autoHideMenuBar: true,
    webPreferences: {
      session: deskSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Security lock: block navigation to untrusted origins inside the desktop window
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

  win.loadURL(CONTROL_URL);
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
