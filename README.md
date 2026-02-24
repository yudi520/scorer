# 计分器 - 独立 Android 应用

基于 uni-app 开发的计分器应用，支持独立运行，无需服务器。

## 功能特性

- **离线模式**: 无需网络连接，完全本地运行
- 创建/加入房间
- 资金管理
- 茶水费用记录
- 结算功能
- 数据存储在内存中，应用关闭后自动清空

## 运行模式

### 当前模式：离线优先
- 应用启动即可使用，无需任何服务器
- 所有数据存储在本地内存中
- 适合单机使用或临时记录

### 未来扩展（可选）
- 混合模式：离线优先，有网络时同步到云端
- WebSocket 模式：多设备实时同步
- 局域网模式：同网络设备直接通信

## 快速开始

### 安装依赖

```bash
npm install
```

### H5 开发

```bash
npm run dev:h5
```

访问 http://localhost:3000 查看应用

### 构建 H5

```bash
npm run build:h5
```

## Android APK 构建

### 前置要求

- Node.js
- Android SDK
- Gradle
- Cordova CLI

安装 Cordova:
```bash
npm install -g cordova
```

### 构建步骤

```bash
# 1. 构建 H5 并复制到 Cordova
npm run build:h5
npm run copy:cordova

# 2. 初始化 Cordova Android 平台（首次）
cd platforms/android
cordova platform add android

# 3. 构建 APK
cordova build android

# 或使用一键构建脚本（需要先初始化 Cordova）
npm run build:apk
```

### APK 输出位置

```
platforms/android/app/build/outputs/apk/
```

## 项目结构

```
src/
├── pages/           # 页面
│   ├── index/       # 首页
│   ├── room/        # 房间相关页面
│   ├── fund/        # 资金管理
│   ├── tea/         # 茶水费用
│   └── settle/      # 结算
├── utils/           # 工具类
│   ├── localDataService.js  # 本地数据服务（离线模式）
│   └── socketService.js     # WebSocket 服务（在线模式，未使用）
├── static/          # 静态资源
├── App.vue          # 根组件
├── main.js          # 入口文件
├── manifest.json    # uni-app 配置
└── pages.json       # 页面配置

platforms/
└── android/         # Cordova Android 项目
    ├── config.xml   # Cordova 配置
    ├── www/         # H5 构建输出目录
    └── package.json # Cordova 依赖

scripts/
├── copy-to-cordova.js    # 复制 H5 到 Cordova
└── build-apk.sh          # APK 构建脚本
```

## 技术栈

- uni-app
- Vue.js 3
- Vite
- Cordova
- 本地数据服务（内存存储）

## 数据服务说明

### localDataService

应用使用 `localDataService` 进行本地数据管理：

```javascript
import localDataService from '@/utils/localDataService.js';

// 创建房间
localDataService.createRoom({ name: '我的房间', playerName: '张三' });

// 加入房间
localDataService.joinRoom({ inviteCode: 'ABC123', playerName: '李四' });

// 添加资金
localDataService.addFund({ roomId: 'xxx', playerId: 'xxx', amount: 100, description: '买分' });

// 添加茶水费
localDataService.addTeaFee({ roomId: 'xxx', amount: 50, description: '奶茶' });

// 计算结算
localDataService.calculateSettlement({ roomId: 'xxx' });
```

### 数据特性

- **内存存储**: 所有数据存储在内存中，应用关闭后清空
- **事件驱动**: 使用事件监听器模式，响应数据变化
- **即时响应**: 所有操作都是同步的，无需等待网络
- **测试数据**: 启动时自动创建测试房间（邀请码：TEST01）

## 可用脚本

### 开发
- `npm run dev:h5` - 启动 H5 开发服务器
- `npm run dev:mp-weixin` - 启动微信小程序开发

### 构建
- `npm run build:h5` - 构建 H5 生产版本
- `npm run build:mp-weixin` - 构建微信小程序
- `npm run copy:cordova` - 复制 H5 构建到 Cordova
- `npm run build:apk` - 一键构建 Android APK

## 配置说明

### 应用配置

编辑 `src/manifest.json` 来修改:
- 应用名称
- 版本号
- 图标
- 启动页

### Cordova 配置

编辑 `platforms/android/config.xml` 来修改:
- 应用 ID (package id)
- 版本号
- 权限
- 平台特定设置

### 本地数据配置

编辑 `src/utils/localDataService.js` 来修改:
- 测试数据
- 邀请码生成规则
- 默认房间设置

## 故障排除

### H5 构建失败
确保所有依赖已安装:
```bash
npm install
```

### Cordova 构建失败
1. 确保 Android SDK 已正确安装
2. 设置 ANDROID_HOME 环境变量
3. 检查 Gradle 是否正确配置

### APK 安装失败
- 检查 Android 版本兼容性 (最低 API 21)
- 允许安装未知来源应用

### 应用无响应
- 检查浏览器控制台是否有错误
- 清除应用数据后重试
- 重启应用

## 使用说明

### 创建房间
1. 打开应用
2. 点击"创建房间"
3. 输入房间名称和你的昵称
4. 点击确定，系统会生成邀请码

### 加入房间
1. 在首页点击"加入房间"
2. 输入6位邀请码
3. 输入你的昵称
4. 点击确定加入

### 管理资金
1. 进入房间后，点击"资金"标签
2. 点击"增加资金"或"减少资金"
3. 输入金额和描述
4. 查看资金记录

### 添加茶水费
1. 进入房间后，点击"茶水"标签
2. 点击"添加茶水费"
3. 输入金额和描述
4. 查看茶水费记录

### 结算
1. 进入房间后，点击"结算"标签
2. 点击"计算结算"
3. 查看每个人的应支付金额

## 未来计划

- [ ] 添加数据持久化（本地存储）
- [ ] 添加云端同步功能
- [ ] 支持多设备实时同步
- [ ] 添加更多统计功能
- [ ] 支持自定义玩家头像

## 许可证

MIT
