#!/usr/bin/env bash
# 计分器 Docker 一键部署脚本（在服务器上运行）
# 用法: bash deploy.sh [--port 19721]
set -e

PORT="${PORT:-19721}"
if [ "$1" = "--port" ] && [ -n "$2" ]; then
  PORT="$2"
fi

echo "==> 检查 Docker ..."
if ! command -v docker >/dev/null 2>&1; then
  echo "未安装 Docker，尝试自动安装（使用官方脚本）..."
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  echo "错误: 未找到 docker compose 插件" >&2
  exit 1
fi

echo "==> 构建并启动容器（端口 ${PORT}）..."
PORT="${PORT}" ADMIN_KEY="${ADMIN_KEY:-}" $COMPOSE up -d --build

echo
echo "==> 部署完成！"
docker ps --filter name=scorer --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
echo
SERVER_IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo "访问地址: http://${SERVER_IP:-<服务器IP>}:${PORT}"
echo "查看日志: docker logs -f scorer"
