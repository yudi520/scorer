#!/usr/bin/env node

/**
 * 启动嵌入式服务器 - 使用端口检查验证启动
 */

const http = require('http');

console.log('🚀 启动嵌入式服务器...');
console.log('');

const { spawn } = require('child_process');

const serverPath = './server/embedded-server.js';

// 启动服务器
const server = spawn('node', [serverPath], {
  shell: true,
  detached: false
});

server.on('error', (err) => {
  console.error('❌ 服务器启动失败:', err);
  process.exit(1);
});

console.log('服务器进程已启动，PID:', server.pid);
console.log('');
console.log('📝 等待服务器启动...');
console.log('');

// 轮询检查服务器是否启动
let attempts = 0;
const maxAttempts = 30; // 最多等待30秒
const checkInterval = setInterval(() => {
  attempts++;

  try {
    // 尝试连接 HTTP 端口
    const options = {
      hostname: 'localhost',
      port: 8080,
      path: '/',
      method: 'GET',
      timeout: 1000
    };

    const req = http.request(options, (res) => {
      if (res.statusCode === 200) {
        console.log('✅ 服务器已就绪！');
        console.log('');
        console.log('📝 服务器信息：');
        console.log('   - HTTP 服务: http://localhost:8080');
        console.log('   - WebSocket: ws://localhost:8080');
        console.log('');
        console.log('💡 提示：');
        console.log('   - 浏览器访问: http://localhost:8080');
        console.log('   - 局域网设备访问: http://<你的IP>:8080');
        console.log('   - 按 Ctrl+C 停止服务器');
        console.log('');

        clearInterval(checkInterval);
      }
      res.end();
    }).on('error', (err) => {
      // 忽略连接拒绝错误
      if (err.code !== 'ECONNREFUSED') {
        console.error('检查错误:', err);
      }
    });

    req.on('timeout', () => {
      req.destroy();
    });

  } catch (err) {
    console.error('检查出错:', err);
  }

  // 超时停止检查
  if (attempts >= maxAttempts) {
    console.log('');
    console.log('⚠️  服务器启动超时');
    console.log('请检查是否有防火墙或端口占用问题');
    console.log('');
    console.log('💡 服务器进程仍在运行，PID:', server.pid);
    console.log('   如果服务器正常，日志将在控制台输出');
    console.log('');

    clearInterval(checkInterval);
  }
}, 1000);

// 优雅退出
process.on('SIGINT', () => {
  console.log('');
  console.log('🛑 正在停止服务器...');
  console.log('');

  clearInterval(checkInterval);
  server.kill();

  console.log('服务器已停止');
  process.exit(0);
});

process.on('SIGTERM', () => {
  clearInterval(checkInterval);
  server.kill();
  process.exit(0);
});
