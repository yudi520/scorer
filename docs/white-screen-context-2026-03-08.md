# Scorer Android 白屏问题上下文（2026-03-08）

## 2026-03-11 新结论
- `logcat_output.txt` 显示 `CordovaActivity` 已启动，并成功导航到 `https://localhost/index.html`。
- 当前日志里没有看到首页业务代码的 `console.log`，说明问题更像是首屏初始化链路不完整，而不是单纯接口报错。
- 代码确认到一个高风险点：
  - 当 `cordova.js`/插件初始化不完整时，运行环境会被误判成普通 H5。
  - 此时页面地址是 `https://localhost/index.html`，`socket.js` 会把 WebSocket 地址推断成 `wss://localhost`，而不是本地内嵌服务 `ws://localhost:8080`。
- 当前 `build-apk.bat` 实际写入的 Cordova 工程是外层目录：
  - `E:\others\Mini-Program\Score`
- 仓库内的：
  - `E:\others\Mini-Program\Scorer\Score`
  只是一个副本，不能当成真实 APK 输出目录。

## 2026-03-11 已做修正
1. 嵌入式运行环境识别
- `src/utils/socket.js`
- 新增 `isEmbeddedRuntime()`，不再只依赖 `window.cordova`。
- 现在遇到 `https://localhost`、`window.nodejs`、`window.__SCORER_EMBEDDED_RUNTIME__` 时，统一按嵌入式 App 处理，并强制使用：
  - `ws://localhost:8080`

2. 首页启动时机
- `src/pages/index/index.vue`
- 首页不再在嵌入式运行环境下预连接 WebSocket，避免刚进首页就触发错误的连接流程。

3. 创建房间环境判断
- `src/pages/room/create/create.vue`
- 创建房间流程改为使用统一的嵌入式运行环境判断，不再只看 `window.cordova`。

4. Node.js 启动脚本注入
- `build-apk.bat`
- `scripts/copy-to-cordova.js`
- 注入的 `start-nodejs.js` 现在会提前写入：
  - `window.__SCORER_EMBEDDED_RUNTIME__ = true`
  - `window.nodejsStarting`
  - `window.nodejsReady`
- 并统一派发：
  - `nodejs-ready`
  - `nodejs-error`
  - `nodejs-unavailable`

5. 新发现的打包链问题
- 2026-03-11 19:43 新日志确认：
  - `CordovaActivity` 能打开 `https://localhost/index.html`
  - 但业务 `console.log` 一条都没有
- 进一步检查发现真正打包目录存在两个问题：
  - `E:\others\Mini-Program\Score\www\index.html` 被批处理注入步骤写坏，`</title>` 被破坏成了无效内容
  - `E:\others\Mini-Program\Score\platforms\android\app\src\main\assets\www\index.html` 仍停留在 2026-03-08 的旧版本，说明平台资产目录没有拿到最新 `www`
- 这会直接导致：
  - `<script type="module">` 入口可能根本没有被浏览器当成有效标签执行
  - APK 实际运行的仍可能是旧资源或混合资源

6. 2026-03-11 第二轮修正
- 新增：
  - `E:\others\Mini-Program\Scorer\scripts\inject-cordova-head.js`
- 调整：
  - `E:\others\Mini-Program\Scorer\build-apk.bat`
  - `E:\others\Mini-Program\Scorer\scripts\copy-to-cordova.js`
- 现在不再使用 PowerShell 直接改 `index.html`，改为 Node 脚本按 UTF-8 注入 `cordova.js` / `start-nodejs.js`
- `build-apk.bat` 在 `cordova prepare android` 之后，会再把 `E:\others\Mini-Program\Score\www` 强制同步到：
  - `E:\others\Mini-Program\Score\platforms\android\app\src\main\assets\www`
- 目标是消除：
  - HTML 被写坏
  - Android 最终资产目录残留旧 chunk

## 当前现象
- 手机打开 App 首页白屏。
- 安装包来源：`E:\others\Mini-Program\Score\platforms\android\app\build\outputs\apk\debug\app-debug.apk`。

## 已完成修复
1. 内嵌 Node.js 依赖打包
- 已把 `ws` 依赖复制到 APK 的 node 项目中。
- 已确认 Android 资产目录存在：
  - `E:\others\Mini-Program\Score\platforms\android\app\src\main\assets\www\nodejs-project\node_modules\ws`

2. 服务页面 Node 启动路径
- 已将 `nodejs.start('nodejs-project/main.js', ...)` 改为 `nodejs.start('main.js', ...)`：
  - `E:\others\Mini-Program\Scorer\src\pages\server\server.vue`

3. 打包脚本稳定性
- 已重写打包脚本，避免之前转义/编码污染：
  - `E:\others\Mini-Program\Scorer\build-apk.bat`
- 当前流程：H5 构建 -> 拷贝 dist -> 写入 nodejs-project -> 拷贝 ws -> 注入脚本 -> `cordova prepare android` -> `cordova build android`

## 构建结果证据
- 本地最新成功构建时间：`2026-03-08 10:25:11`
- APK 路径：
  - `E:\others\Mini-Program\Score\platforms\android\app\build\outputs\apk\debug\app-debug.apk`

## 已确认关键事实
1. App 资产已刷新
- Android 资产目录中的 `index.html`、`start-nodejs.js` 时间戳已更新（`2026-03-08 10:19:52`）。

2. Cordova 运行时文件仍缺失
- 在目录 `E:\others\Mini-Program\Score\platforms\android\app\src\main\assets\www` 中，以下文件/目录不存在：
  - `cordova.js`
  - `cordova_plugins.js`
  - `plugins/`

3. `index.html` 仍注入了 Cordova 脚本
- 当前 `index.html` 包含：
  - `<script src="cordova.js"></script>`
  - `<script src="start-nodejs.js"></script>`
- 但由于 `cordova.js` 实际缺失，运行时初始化可能不完整。

## 未决假设
1. 白屏由 Cordova 运行时 JS 文件缺失导致。
2. 白屏由 Vue 挂载前的运行时 JS 报错导致（需设备日志确认）。
3. 设备 WebView 对模块脚本（`type="module"`）兼容异常。

## 下一步（必须）
1. 重新执行最新打包脚本，确认：
  - `E:\others\Mini-Program\Score\www\index.html` 中 `</title>` 正常
  - `E:\others\Mini-Program\Score\platforms\android\app\src\main\assets\www\index.html` 与 root `www` 同步
2. 重装 APK 后再次抓冷启动日志，重点关注首屏前 3 秒内的首个错误：

```bash
adb logcat -c
adb logcat | findstr /I "chromium SystemWebView cr_AwContents Console Cordova Uncaught TypeError ReferenceError"
```

然后启动 App，截取前 10-20 行错误日志。 adb logcat -d > log.txt

## 本轮涉及文件
- `E:\others\Mini-Program\Scorer\build-apk.bat`
- `E:\others\Mini-Program\Scorer\scripts\copy-to-cordova.js`
- `E:\others\Mini-Program\Scorer\src\utils\socket.js`
- `E:\others\Mini-Program\Scorer\src\pages\index\index.vue`
- `E:\others\Mini-Program\Scorer\src\pages\room\create\create.vue`
- `E:\others\Mini-Program\Scorer\src\pages\server\server.vue`
- `E:\others\Mini-Program\Scorer\index.html`

## 维护约定
- 从现在开始：每次对白屏问题做任何代码或脚本修改，都必须同步更新本文件（时间、改动、结论、下一步）。
