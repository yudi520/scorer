# Docker 部署指南

将计分器（H5 + WebSocket 服务器）以 Docker 方式部署到服务器。

## 架构

多阶段构建：

1. **构建阶段**（node:22-alpine）：`npm ci` 安装依赖，`vite build` 构建 H5 到 `dist/`
2. **运行阶段**（node:22-alpine）：仅包含 `server/embedded-server.js`、`ws` 依赖和构建产物，单端口同时提供静态页面 + WebSocket

前端 `src/utils/socket.js` 会自动使用页面地址连接 WebSocket，因此浏览器访问 `http://服务器IP:19721` 即可开箱即用，无需任何额外配置。

## 文件

| 文件 | 说明 |
| --- | --- |
| `Dockerfile` | 多阶段构建 |
| `.dockerignore` | 构建上下文裁剪（排除 node_modules / apk / 日志等） |
| `docker-compose.yml` | 端口、数据卷、健康检查、重启策略 |
| `deploy.sh` | 服务器上的一键部署脚本 |

## 在服务器上部署

### 方式一：一键脚本（推荐）

代码推到 GitHub 后，在服务器上：

```bash
# 首次部署
git clone <你的仓库地址> /opt/scorer
cd /opt/scorer
bash deploy.sh            # 默认端口 19721
bash deploy.sh --port 80  # 或指定宿主机端口

# 后续更新
cd /opt/scorer
git pull
docker compose up -d --build
```

> 服务器上构建（而非本机构建镜像再传输）：Docker 多阶段构建会自行安装依赖并构建 H5，服务器无需安装 Node.js。

### 方式二：手动执行

```bash
cd /opt/scorer
docker compose up -d --build
```

### 更新部署

```bash
# 上传新代码后
docker compose up -d --build
```

## 常用命令

```bash
docker logs -f scorer        # 查看日志
docker restart scorer        # 重启
docker compose down          # 停止
curl http://127.0.0.1:19721/api/server-info   # 健康检查
```

## 房间状态管理页（可选）

设置 `ADMIN_KEY` 后可随时在浏览器查看房间状态：

```bash
ADMIN_KEY=你的密钥 bash deploy.sh   # 或 docker compose up -d --build 时带上该变量
```

浏览器打开 `http://服务器IP:19721/admin?key=你的密钥`：房间列表、在线成员、流水池、茶水统计、单房间流水明细，支持自动刷新。不设置密钥时该功能关闭；接口只读且不含成员令牌。

## 防火墙 / 安全组

放行 TCP 端口（默认 19721）：

```bash
# Ubuntu/Debian
ufw allow 19721/tcp

# CentOS/RHEL
firewall-cmd --permanent --add-port=19721/tcp && firewall-cmd --reload
```

云服务器（阿里云/腾讯云等）还需在控制台安全组放行对应端口。

## 域名 + HTTPS（可选）

房间数据实时落盘到容器内 `/app/server/data`（compose 已挂载 `./scorer-data`），重启容器后房间自动恢复；仅解散或 10 分钟无人在线的房间会被清除。

如需域名 + HTTPS，在服务器上用 Nginx 反代（WebSocket 升级头必须配置）：

```nginx
server {
    listen 80;
    server_name your.domain.com;

    location / {
        proxy_pass http://127.0.0.1:19721;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

服务器已支持 `Host` / `X-Forwarded-Proto` 头，分享出去的地址会自动使用用户实际访问的域名。
