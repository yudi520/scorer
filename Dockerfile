# ---------- 第一阶段：构建 H5 前端 ----------
FROM node:22-alpine AS build

WORKDIR /app

# 先复制依赖清单，利用 Docker 层缓存
COPY package.json package-lock.json ./
# BuildKit 缓存挂载：npm 下载缓存跨构建复用，依赖层失效时也无需重新下载全部包
RUN --mount=type=cache,target=/root/.npm \
    npm ci --prefer-offline --no-audit

# 复制源码并构建 H5
COPY . .
RUN npm run build:h5

# ---------- 第二阶段：运行服务器 ----------
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

# 安装服务器依赖（ws）
COPY server/package.json server/package-lock.json ./server/
RUN --mount=type=cache,target=/root/.npm \
    cd server && npm ci --omit=dev --prefer-offline --no-audit

# 复制服务器代码与状态页
COPY server/embedded-server.js ./server/
COPY server/admin.html ./server/

# 复制前端构建产物
COPY --from=build /app/dist ./dist

EXPOSE 19721

WORKDIR /app/server

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT:-19721}/ >/dev/null 2>&1 || exit 1

CMD ["node", "embedded-server.js"]
