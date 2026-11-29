@echo off
chcp 65001 >nul
cd /d %~dp0

echo ========================================
echo   计分器本地测试服务器
echo ========================================

if not exist "dist\index.html" (
    echo [!] 未找到 dist 构建产物，正在构建 H5...
    call npm run build:h5
    if errorlevel 1 (
        echo [ERROR] 构建失败，请检查 npm install 是否执行过
        pause
        exit /b 1
    )
)

echo.
echo 服务器启动中: http://127.0.0.1:19721
echo 测试开台页面: 项目根目录 test-multiplayer.html（双击打开）
echo 按 Ctrl+C 或关闭本窗口即可停止服务器
echo.
node server\embedded-server.js
pause
