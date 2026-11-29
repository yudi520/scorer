# 对话上下文-Android首页白屏与WebSocket连接失败-待设备验证

## 问题背景

### 项目信息
- 主工作区: `E:\others\Mini-Program\Scorer`
- 实际 Android/Cordova 打包工程: `E:\others\Mini-Program\Score`
- 技术栈:
  - 前端: uni-app / Vue 3 / Vite H5 构建
  - Android 容器: Cordova Android
  - 本地服务: `nodejs-mobile-cordova` 内嵌 Node.js + `ws`

### 当前状态
- 最初问题: App 进入首页白屏。
- 当前阶段: 首页白屏已解决，最新 APK 已重新构建。
- 最新用户反馈: 首页可以看到，但点击“创建房间”仍会超时，近期报错已从 `WebSocket connection failed` 收敛为 `等待内嵌服务启动超时`。
- 当前处理状态: 已继续修复 `nodejs-mobile-cordova` Android 平台绑定、内嵌 Node 资源、Android WebView 本地访问设置，以及 Node 就绪事件桥接逻辑；最新 APK 已重建并安装到真机，待再次验证。

### 涉及组件
- 首页与房间创建页
- WebSocket 客户端连接逻辑
- Cordova `www`/`platform_www`/Android assets 打包链路
- `nodejs-mobile-cordova` 前端运行时注入
- 内嵌 Node.js 启动脚本与本地 `ws://localhost:8080`

## 核心问题

### 问题表现
1. 初始阶段:
   - Android App 进入首页白屏。
   - `logcat_output.txt` 中可见 `https://localhost/index.html` 已加载完成，但业务 `console.log` 几乎不出现。
2. 第二阶段:
   - 白屏消失，首页能显示。
   - 点击“创建房间”时 WebSocket 连接失败。
   - 日志出现:
     - `window.nodejs 存在: false`
     - `window.nodejsReady: false`
     - `window.nodejsStarting: false`
     - `WebSocket connection failed`
3. 最新阶段:
   - `window.nodejs === true`
   - `window.nodejsReady === true`
   - `window.nodejsStarting === false`
   - 但“创建房间”仍在前端报:
     - `等待内嵌服务启动超时`
   - 即 Node 引擎已启动，但前端仍误判“内嵌服务未就绪”。

### 根源分析

#### 根因 1: 旧的损坏首页文件覆盖了新首页
- Cordova Android `prepare` 会按顺序把以下目录合并到最终 `assets/www`:
  - 项目根 `www`
  - `platform_www`
- `platform_www/index.html` 残留了旧且损坏的 H5 首页，内容包括:
  - 错误标题: `<title>计分�?/title>`
  - 旧入口脚本: `./assets/index-z53uQTFm.js`
- 这会覆盖正确的 `www/index.html`，导致模块脚本不执行，出现白屏。

#### 根因 2: `nodejs-mobile-cordova` 前端运行时文件在打包链路中丢失
- 进入第二阶段后，白屏已排除，但房间创建失败。
- `logcat_output.txt` 明确显示 `window.nodejs === false`。
- 这不是 Node.js 业务代码没启动，而是 Cordova 插件前端运行时文件缺失，导致:
  - `cordova.js` / `cordova_plugins.js` 缺失或未进入最终 APK 资源
  - `plugins/nodejs-mobile-cordova/www/nodejs_apis.js`
  - `plugins/nodejs-mobile-cordova/www/nodejs_events.js`
- 结果:
  - `window.nodejs` 无法挂载
  - `start-nodejs.js` 中的 `nodejs.start('main.js')` 根本不会执行
  - `ws://localhost:8080` 没有服务端监听

#### 根因 3: Android 平台原生侧资源与依赖不完整
- 后续真机日志继续显示过以下原生错误:
  - `Class not found`
  - `dlopen failed: library "libc++_shared.so" not found`
  - `Failed to start Node.js: Initialization failed: java.io.FileNotFoundException: nodejs-mobile-cordova-assets`
- 说明即便前端 JS 已注入，Android 平台侧的 `nodejs-mobile-cordova` 绑定、JNI 依赖和内置 assets 仍可能在真实 Cordova 平台工程中缺失。

#### 根因 4: “服务就绪”判定依赖的桥接事件发送方向写错
- 最新真实设备日志确认:
  - `window.nodejsReady: true`
  - `window.nodejsStarting: false`
  - 之后前端仍报 `等待内嵌服务启动超时`
- 这说明失败点已经不在 `nodejs.start()`，而在前端等待的 `nodejs-server-ready` / `server-started` 事件没有送达。
- 进一步核对 `nodejs-mobile-cordova` 官方 sample 后发现:
  - Node 侧应通过 `cordova.channel.post(...)` 向 Cordova 前端发事件
  - 之前 `server/embedded-server.js` 使用了 `nodejs.channel.post(...)`
- 结果:
  - Node 引擎已经启动
  - 但前端收不到服务就绪事件
  - `waitForEmbeddedServerReady()` 超时并错误中断创建房间流程

### 关键数据与证据

#### 白屏阶段证据
- `logcat_output.txt` 中可见:
  - `CordovaWebViewImpl: >>> loadUrl(https://localhost/index.html)`
  - `onPageFinished(https://localhost/index.html)`
  - 但没有业务首页日志

#### WebSocket 阶段证据
- `logcat_output.txt` 中可见:
  - `window.nodejs 存在: false`
  - `window.nodejsReady: false`
  - `尝试连接 WebSocket: ws://localhost:8080`
  - `WebSocket error: [object Event]`
  - `Error: WebSocket connection failed`

#### 最终打包验证证据
- 最新一次高权限打包日志中，`Score\www` 已明确包含:
  - `cordova.js`
  - `cordova_plugins.js`
  - `plugins\nodejs-mobile-cordova\www\nodejs_apis.js`
  - `plugins\nodejs-mobile-cordova\www\nodejs_events.js`
- 最终 APK 合并资源已确认包含:
  - `platforms\android\app\build\intermediates\assets\debug\mergeDebugAssets\www\cordova.js`
  - `platforms\android\app\build\intermediates\assets\debug\mergeDebugAssets\www\cordova_plugins.js`
  - `platforms\android\app\build\intermediates\assets\debug\mergeDebugAssets\www\plugins\nodejs-mobile-cordova\www\nodejs_apis.js`

#### Android 原生修复阶段证据
- `adb` 日志曾明确出现:
  - `Failed to start Node.js: Initialization failed: java.io.FileNotFoundException: nodejs-mobile-cordova-assets`
  - `dlopen failed: library "libc++_shared.so" not found`
- 后续修复后启动日志已出现:
  - `Node.js server started`
  - `📝 访问地址: http://localhost:8080`
- 这表明 Node 引擎与本地服务已经能够启动。

#### 最新根因证据
- 最新 `adb` 日志中可见:
  - `window.nodejsReady: true`
  - `window.nodejsStarting: false`
  - `目标服务器: ws://localhost:8080`
  - 约 15 秒后:
    - `错误对象: Error: 等待内嵌服务启动超时`
- 同一轮日志里没有出现:
  - `Embedded server reported ready`
- 结论:
  - 当前超时来自前端等待 `nodejs-server-ready` 事件
  - 不是 `nodejs.start()` 本身失败

## 实现目标

### 主要目标
- 让 Android APK 正常进入首页，不再白屏。
- 让“创建房间”能够成功启动内嵌 Node.js 服务并连接 WebSocket。

### 具体要求
- App 运行在 `https://localhost/index.html` 时，识别为嵌入式运行环境。
- 内嵌环境的 WebSocket 始终连接 `ws://localhost:8080`。
- 打包出的 APK 必须包含:
  - 正确的 H5 首页
  - Cordova 运行时
  - `nodejs-mobile-cordova` 前端模块
  - Node.js 内嵌项目和 `ws` 依赖

### 约束条件
- 不能只修工作区内的 `Scorer/Score` 副本，必须针对真实外部工程 `E:\others\Mini-Program\Score`。
- 文件编辑需优先通过 `apply_patch` 完成。
- 外部 Cordova 工程写入在当前环境下部分场景需要提权执行。

## 技术约束

### 必须遵守的原则
- 不回退用户已有改动。
- 优先修打包链路，再处理业务运行时。
- 所有判断以 APK 最终合并资源为准，而不是只看工作区源码。

### 技术限制
- 当前可写根目录主要是:
  - `E:\others\Mini-Program\Scorer`
- `E:\others\Mini-Program\Score` 的某些写操作在普通沙箱下会失败，必要时需要 elevated build。
- `cordova prepare` 和 `cordova build` 可能再次覆盖 `assets/www`，因此注入点必须放在正确阶段。

### 关键文件
- 工作区前端:
  - `src/utils/socket.js`
  - `src/pages/index/index.vue`
  - `src/pages/room/create/create.vue`
- 打包脚本:
  - `build-apk.bat`
  - `scripts/inject-cordova-head.js`
  - `scripts/restore-cordova-nodejs-runtime.js`
- Node 服务:
  - `server/embedded-server.js`

## 已尝试的方案

### 失败方案 1: 只修首页业务代码
- 动作:
  - 增加嵌入式运行环境判断
  - 让首页在嵌入环境不提前预连 WS
  - 创建房间页在嵌入环境连接 `ws://localhost:8080`
- 结果:
  - 无法解决白屏
- 原因:
  - 问题不在业务逻辑，而在打包进 APK 的 `index.html` 已被旧文件覆盖。

### 失败方案 2: 只修 `www/index.html`
- 动作:
  - 修复 `Score\www\index.html`
  - 注入 `cordova.js` 与 `start-nodejs.js`
- 结果:
  - 最终 APK 仍可能白屏
- 原因:
  - `platform_www` 残留旧首页，在 `cordova prepare` 合并时优先级更高。

### 失败方案 3: 只同步 `app/src/main/assets/www`
- 动作:
  - 构建后手动把 `www` 同步到 Android assets
- 结果:
  - 构建后仍可能被 `cordova build android` 内部再次 `prepare` 回滚
- 原因:
  - 注入点放错了，必须把关键运行时文件前移到 `Score\www` 源头。

### 失败方案 4: 普通权限直接把 Cordova 运行时文件写进外部工程
- 动作:
  - 直接 `copy`/`xcopy` 到 `E:\others\Mini-Program\Score\platforms\android\app\src\main\assets\www`
- 结果:
  - 出现 `Access is denied`
- 原因:
  - 当前环境对外部 Cordova 工程部分写入需要 elevated 执行。

## ✅ 当前方案/最终方案

### 设计思路
- 先修白屏链路，再修 WebSocket 链路。
- 白屏问题通过清理 `platform_www` 残留旧 H5 产物解决。
- WebSocket 问题通过恢复 Cordova 插件前端运行时、确保 `window.nodejs` 能注入、并让 Node 服务启动状态可观测来解决。

### 核心机制

#### 1. 嵌入式环境识别
- 在以下任一条件成立时视为嵌入式运行环境:
  - `window.cordova`
  - `window.nodejs`
  - `window.__SCORER_EMBEDDED_RUNTIME__`
  - 页面 URL 为 `https://localhost` 或 `https://127.0.0.1`

#### 2. 内嵌 WebSocket 地址固定
- 嵌入环境默认使用:
  - `ws://localhost:8080`

#### 3. 首页不在嵌入环境下预连接
- 避免在 Node 服务尚未启动前就报连接失败。

#### 4. Node 启动状态桥接
- `start-nodejs.js` 现在会暴露:
  - `window.__SCORER_EMBEDDED_RUNTIME__`
  - `window.nodejsStarting`
  - `window.nodejsReady`
  - `window.nodejsServerReady`
- 监听事件:
  - `nodejs-ready`
  - `nodejs-error`
  - `nodejs-unavailable`
  - `nodejs-server-ready`

#### 5. Android 平台原生修复自动化
- 新增并持续增强:
  - `scripts/ensure-cordova-nodejs-plugin.js`
- 当前负责:
  - 修复 Android 平台缺失的 `NodeJS.java`
  - 修复 `config.xml` 中的 `NodeJS` feature
  - 拷贝 `nodejs-mobile-cordova-assets`
  - 拷贝 `libc++_shared.so`
  - 给 `MainActivity` 打开 mixed content
  - 给 `AndroidManifest.xml` 增加 localhost cleartext/network security 配置
- 且已接入 `build-apk.bat`，并在 `cordova prepare android` 之后再次执行，避免平台生成覆盖。

#### 6. WebSocket 连接在嵌入环境下允许短周期重试
- `socket.js` 已改为在嵌入环境下，首轮失败不立即彻底 reject，而是在超时前持续重试几次，减小 Node 服务刚启动的竞态影响。

#### 7. 打包阶段恢复 Cordova 运行时
- 新增本地 staging 脚本:
  - `scripts/restore-cordova-nodejs-runtime.js`
- 作用:
  - 生成 `cordova.js`
  - 生成 `cordova_plugins.js`
  - 生成 `plugins/nodejs-mobile-cordova/www/nodejs_apis.js`
  - 生成 `plugins/nodejs-mobile-cordova/www/nodejs_events.js`
- 注入位置:
  - 先注入 `E:\others\Mini-Program\Score\www`
  - 再执行 `cordova prepare android`
  - 最后同步到 Android assets

## 关键代码变更

### 已修改文件

#### 1. `src/utils/socket.js`
- 增加嵌入式运行环境检测
- 内嵌模式固定连接 `ws://localhost:8080`
- 连接阶段加入更长超时和重试逻辑

#### 2. `src/pages/index/index.vue`
- 首页在嵌入环境中跳过预连接 WebSocket

#### 3. `src/pages/room/create/create.vue`
- 创建房间前输出更完整诊断日志
- 在嵌入环境增加延时与超时控制
- 当前已调整为:
  - 若 `window.nodejsReady === true`，即使 `server-started` 事件丢失，也不再卡死在 `waitForEmbeddedServerReady()`

#### 4. `build-apk.bat`
- 重构打包流程
- 清理 `platform_www` 残留旧首页
- 在 `Score\www` 中注入:
  - `start-nodejs.js`
  - `cordova.js`
  - `cordova_plugins.js`
  - `plugins/nodejs-mobile-cordova/...`
- 在 `cordova prepare android` 后再次执行平台修复脚本
- 再执行 `cordova build`

#### 5. `scripts/inject-cordova-head.js`
- 安全地向 `index.html` 注入:
  - `cordova.js`
  - `start-nodejs.js`
- 校验 `</title>` 和注入结果，避免乱码/坏 HTML

#### 6. `scripts/restore-cordova-nodejs-runtime.js`
- 新增
- 用于重建最小可用的 Cordova + nodejs-mobile 前端运行时资源

#### 7. `scripts/ensure-cordova-nodejs-plugin.js`
- 新增并持续增强
- 用于修复真实外部 Cordova Android 平台中缺失的 nodejs-mobile 原生绑定和本地 WebView 设置

#### 8. `server/embedded-server.js`
- Node 侧向前端发送“服务已启动”事件时，已从错误的 `nodejs.channel.post(...)` 改为插件实际支持的 `cordova.channel.post(...)`

#### 7. `docs/white-screen-context-2026-03-08.md`
- 之前用于白屏阶段记录的文档

### 代码规模
- 属于多文件中等规模修复，核心变更集中在:
  - 前端连接逻辑
  - APK 打包链路
  - Cordova 运行时恢复

## 当前进度

### 已完成
- 已定位首页白屏根因。
- 已解决首页白屏。
- 已定位房间创建失败根因之一: `window.nodejs === false`。
- 已修复打包链路，确保 Cordova runtime 与 nodejs-mobile plugin JS 进入最终合并资源。
- 已修复 Android 平台缺失的 NodeJS 插件绑定、`libc++_shared.so`、`nodejs-mobile-cordova-assets`。
- 已补 Android WebView mixed content 与 localhost cleartext 配置。
- 已定位最新超时根因: 前端错误依赖 `server-started` 事件，而 Node 侧事件桥接写法不对。
- 已修复 Node 侧事件发送方式与前端就绪判定。
- 已重新构建并安装最新 APK。

### 进行中
- 等待用户在已安装的最新 APK 上再次验证:
  - 点击“创建房间”是否已不再报 `等待内嵌服务启动超时`
  - 是否出现 `WebSocket connected to: ws://localhost:8080`
  - 是否成功收到 `roomCreated`

### 待处理
- 用户设备侧再次回测。
- 若仍失败，需要抓最新 `logcat` 验证:
  - `Node.js server started`
  - `Embedded server reported ready`
  - `WebSocket connected to: ws://localhost:8080`
  - `收到 WebSocket roomCreated 事件`

## 使用方法

### 文档用途
- 用于在新对话中快速恢复这次排查和修复上下文。
- 适合在重新排查 Android APK / Cordova / nodejs-mobile 集成问题时作为入口。

### 新对话中建议的使用方式
1. 先把本文件发给新对话模型，说明“请基于该上下文继续处理”。
2. 明确当前最新状态，例如:
   - “最新 APK 已安装，创建房间仍失败”
   - 或 “最新 APK 已验证成功”
3. 如果失败，附上新的 `logcat_output.txt`。

### 打包方法
- 当前建议统一通过以下脚本重建:
  - `E:\others\Mini-Program\Scorer\build-apk.bat`
- 最新 APK 位置:
  - `E:\others\Mini-Program\Score\platforms\android\app\build\outputs\apk\debug\app-debug.apk`

### 调试重点
- 查看创建房间时的日志中是否出现:
  - `window.nodejs 存在: true`
  - `Node.js server started`
  - `Embedded server reported ready`
  - `WebSocket connected to: ws://localhost:8080`
  - `收到 WebSocket roomCreated 事件`

### 注意事项
- 不要只改 `Scorer\Score` 目录里的副本，真实打包工程是外部目录 `E:\others\Mini-Program\Score`。
- 不要再只检查 `dist` 或 `Score\www`，最终以:
  - `platforms\android\app\build\intermediates\assets\debug\mergeDebugAssets\www`
  为准。
- `cordova build android` 可能再次执行 prepare，任何关键运行时注入必须在 `Score\www` 源头完成。

## 已知问题和待解决

### 已知问题
- 虽然白屏、前端运行时丢失、Android 原生依赖缺失、localhost 访问限制、Node 就绪事件桥接问题都已修正，但最新 APK 仍需用户设备侧最终确认。
- 目前主要剩余风险是:
  - WebSocket 握手或消息收发路径还有未覆盖的真实设备兼容问题
  - `roomCreated` 业务消息链路仍可能存在新的阻塞点

### 待解决问题
- 最新 APK 安装后，“创建房间”是否已经恢复正常。
- 如果仍失败，需要确认失败发生在以下哪一步:
  1. `window.nodejs` 注入失败
  2. `nodejs.start('main.js')` 调用失败
  3. Node 服务未正确发出或前端未正确消费就绪事件
  4. WebSocket 握手失败
  5. WebSocket 已连接但 `roomCreated` 业务消息未返回

## 下一步计划

1. 让用户安装最新 APK 并测试“创建房间”。
2. 如果成功:
   - 记录结果
   - 视情况清理调试日志或整理正式文档
3. 如果失败:
   - 获取新 `logcat`
   - 搜索以下关键字:
     - `window.nodejs`
     - `Node.js server started`
     - `Embedded server reported ready`
     - `nodejs-mobile-cordova plugin not found`
     - `Failed to start Node.js`
     - `WebSocket connected`
     - `WebSocket error`
4. 若日志显示 `window.nodejsReady === true` 但仍超时:
   - 优先检查 `server-started` / `nodejs-server-ready` 是否已送达
   - 再检查 `WebSocket connected` 与 `roomCreated`

## 备注

### 开发心得
- 这次问题的关键不是单点业务代码，而是“真实 APK 最终资源”与“工作区源码”之间发生了分叉。
- Cordova 这类混合容器问题，必须优先确认:
  - 最终加载的 `index.html` 是谁
  - 最终 APK 里有哪些 JS 真正存在
  - 插件前端 runtime 是否被注入

### 经验教训
- 不能只看 `dist` 正常就认为 APK 正常。
- 不能只看 `Score\www` 正常就认为最终 assets 正常。
- 对 Cordova 项目，`platform_www`、`www`、`app/src/main/assets/www`、`mergeDebugAssets/www` 都要核对。

### 参考线索
- `logcat_output.txt`
- Cordova Android `prepare.js`
- Cordova Common `PluginManager.js`
- `nodejs-mobile-cordova` 的 `plugin.xml` 与 `www/nodejs_apis.js`
