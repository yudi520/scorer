# 计分器 Scorer

多人共享资金池计分器：房主创建房间，其他人打开分享链接或输入网址即可加入，所有操作实时同步。

适用于棋牌局记分、共享资金池管理、茶水费分摊与结算。

## 功能特性

- **多设备实时同步**：房主开房，其他人用浏览器直接加入，WebSocket 实时双向同步
- **共享资金池**：所有人共同操作一个资金池，可存取任意金额并记录流水
- **茶水费**：单独记账，结算时自动按人头分摊
- **一键结算**：自动计算每人应付/应收金额
- **链接加入**：一键复制邀请链接，对方打开填昵称即进房
- **离线兼容**：支持单机离线使用

## 快速开始（Docker 部署）

服务器只需安装 Docker，无需 Node.js：

```bash
git clone https://github.com/yudi520/scorer
cd scorer
bash deploy.sh        # 默认端口 19721，可用 --port 80 指定端口
```

浏览器访问 `http://服务器IP:19721` 即可直接玩，前端会自动连接同端口的 WebSocket，无需任何配置。

> 详细说明（防火墙放行、域名 + HTTPS 反代、更新部署）见 [DEPLOY.md](DEPLOY.md)。

## 本地开发

```bash
npm install

# H5 前端开发服务器（端口 3000）
npm run dev:h5

# WebSocket 服务器（端口 19721）
npm run server

# 同时启动两者
npm run dev:all
```

## 使用说明

1. 创建房间：输入房间名、人数、初始资金，创建后获得 6 位邀请码
2. 其他人：浏览器打开邀请链接（自动预填邀请码），输入昵称加入
3. 资金池：进入房间后操作"存入/取出"，所有设备实时更新
4. 茶水费：点击"茶水"标签添加，结算时自动均摊
5. 结算：点击"结算"标签一键计算，展示每人应支付金额

**房间机制**：

- 昵称防冒名：同房间昵称唯一，重连时按本机保存的身份自动识别
- 退出/断开即释放座位，其他人实时看到成员变化
- 房间数据保存在服务器内存中，服务重启后房间清空；房间 10 分钟无人在线自动清除

## 多端互通

| 端 | 加入方式 |
| --- | --- |
| 手机 APP（房主） | APP 内嵌服务器，分享局域网链接给同 WiFi 的人 |
| 浏览器 | 打开部署服务器的邀请链接 |
| APP 连远程服务器 | APP"服务器设置"里填部署服务器地址，与网页玩家同房间游玩 |

## 打包 APK（可选）

房主也可以用 Android APP 开房（内嵌 Node.js 服务器，局域网内其他人打开链接加入）。

前提：Android SDK、JDK、Gradle 环境就绪（脚本顶部有路径配置），Cordova 打包环境位于 `cordova/` 目录：

```bat
build-apk.bat
```

APK 输出到项目根目录（`scorer-debug.apk`）。

## 技术架构

- **前端**：uni-app + Vue 3 + Vite（H5）
- **后端**：Node.js + WebSocket（`server/embedded-server.js`，静态页面与 WS 同端口）
- **部署**：Docker 多阶段构建
- **APP**：Cordova Android（内嵌 nodejs-mobile 运行服务器）

## 项目结构

```
├── src/                  # uni-app 源码
│   ├── pages/            # 页面（首页/房间/资金/茶水/结算）
│   └── utils/            # socket.js（WS 客户端）、localDataService.js（本地数据）
├── server/               # WebSocket 服务器（同时托管 H5 构建产物）
├── dist/                 # H5 构建产物
├── Dockerfile            # 多阶段构建
├── docker-compose.yml    # 容器编排
└── deploy.sh             # 服务器一键部署脚本
```

## License

[MIT](LICENSE)
