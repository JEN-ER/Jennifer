const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const { fork } = require('child_process');

let mainWindow;
let serverProcess;

function startServer() {
    return new Promise((resolve) => {
        serverProcess = fork(path.join(__dirname, 'server.js'), [], {
            silent: true,
            env: { ...process.env, ELECTRON_RUN: '1' }
        });
        serverProcess.stdout.on('data', (data) => {
            const msg = data.toString();
            if (msg.includes('已启动') || msg.includes('localhost')) resolve();
        });
        setTimeout(resolve, 1500);
    });
}

async function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 860,
        minWidth: 900,
        minHeight: 600,
        frame: true,
        title: '🌲 晨雾轻语 — 课程表 & 待办事项',
        icon: path.join(__dirname, 'public', 'favicon.ico'),
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
        },
        backgroundColor: '#1a1814',
        show: false,
    });

    mainWindow.setMenuBarVisibility(false);
    mainWindow.loadURL('http://localhost:3000');

    mainWindow.once('ready-to-show', () => {
        mainWindow.show();
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    // Open external links in default browser
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        shell.openExternal(url);
        return { action: 'deny' };
    });
}

app.whenReady().then(async () => {
    await startServer();
    await createWindow();
});

app.on('window-all-closed', () => {
    if (serverProcess) serverProcess.kill();
    app.quit();
});

app.on('before-quit', () => {
    if (serverProcess) serverProcess.kill();
});
