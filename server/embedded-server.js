/**
 * 嵌入式服务器 - 在 Cordova APK 中运行
 * 提供 WebSocket 和 HTTP 静态文件服务
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

class EmbeddedServer {
  constructor() {
    this.httpServer = null;
    this.wsServer = null;
    this.port = 8080;
    this.rooms = new Map();
  }

  /**
   * 启动服务器
   */
  start() {
    return new Promise((resolve, reject) => {
      // 创建 HTTP 服务器
      this.httpServer = http.createServer((req, res) => {
        this.handleHttpRequest(req, res);
      });

      // 创建 WebSocket 服务器
      this.wsServer = new WebSocket.Server({ server: this.httpServer });

      this.wsServer.on('connection', (ws, req) => {
        this.handleWebSocketConnection(ws, req);
      });

      // 启动监听
      this.httpServer.listen(this.port, '0.0.0.0', () => {
        console.log(`服务器已启动: http://0.0.0.0:${this.port}`);
        this.getServerInfo().then(info => {
          console.log('局域网地址:', info.lanUrl);
          console.log('✅ WebSocket 服务已就绪');
          console.log('✅ HTTP 服务已就绪');
          resolve(info);
        }).catch(err => {
          console.error('获取服务器信息失败:', err);
          resolve(null);
        });
      });

      // 监听错误事件
      this.httpServer.on('error', (err) => {
        console.error('HTTP 服务器错误:', err);
        reject(err);
      });
    });
  }

  /**
   * 获取服务器信息
   */
  async getServerInfo() {
    // 获取本机 IP 地址
    const os = require('os');
    const interfaces = os.networkInterfaces();
    let lanIp = 'localhost';

    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          lanIp = iface.address;
          break;
        }
      }
    }

    return {
      port: this.port,
      lanUrl: `http://${lanIp}:${this.port}`,
      qrCodeUrl: `http://${lanIp}:${this.port}`
    };
  }

  /**
   * 处理 HTTP 请求
   */
  handleHttpRequest(req, res) {
    // 处理 API 请求
    if (req.url.startsWith('/api/')) {
      this.handleApiRequest(req, res);
      return;
    }

    // 处理静态文件请求
    this.serveStaticFile(req, res);
  }

  /**
   * 处理 API 请求
   */
  handleApiRequest(req, res) {
    const url = req.url.substring(5); // 移除 '/api/'
    const [path, query] = url.split('?');

    res.setHeader('Content-Type', 'application/json');

    switch (path) {
      case 'server-info':
        this.getServerInfo().then(info => {
          res.writeHead(200);
          res.end(JSON.stringify(info));
        });
        break;

      case 'rooms':
        if (req.method === 'GET') {
          res.writeHead(200);
          res.end(JSON.stringify(Array.from(this.rooms.values())));
        }
        break;

      default:
        res.writeHead(404);
        res.end(JSON.stringify({ error: 'Not found' }));
    }
  }

  /**
   * 提供静态文件服务
   */
  serveStaticFile(req, res) {
    // 请求根路径返回 index.html
    let filePath = req.url === '/' ? '/index.html' : req.url;

    // 构建 H5 构建目录的路径
    const h5Path = path.join(__dirname, '../dist/build/h5');

    // 备用：使用 dist 目录
    const distPath = path.join(__dirname, '../dist');

    // 尝试优先使用 h5Path，如果不存在则使用 distPath
    let staticPath;
    if (fs.existsSync(h5Path)) {
      staticPath = h5Path;
    } else {
      staticPath = distPath;
    }

    // 安全检查：防止路径遍历攻击
    const safePath = path.normalize(filePath).replace(/^(\.\.[\/\\])+/g, '');
    const fullPath = path.join(staticPath, safePath);

    fs.readFile(fullPath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('File not found');
        return;
      }

      // 设置正确的 Content-Type
      const ext = path.extname(fullPath);
      const contentTypes = {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.svg': 'image/svg+xml'
      };

      res.setHeader('Content-Type', contentTypes[ext] || 'application/octet-stream');
      res.writeHead(200);
      res.end(data);
    });
  }

  /**
   * 处理 WebSocket 连接
   */
  handleWebSocketConnection(ws, req) {
    console.log('新客户端连接:', req.socket.remoteAddress);

    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data);
        this.handleMessage(ws, message);
      } catch (err) {
        console.error('消息解析错误:', err);
      }
    });

    ws.on('close', () => {
      console.log('客户端断开连接');
      this.handleDisconnect(ws);
    });

    // 发送欢迎消息
    ws.send(JSON.stringify({
      type: 'connected',
      data: { message: '已连接到服务器' }
    }));
  }

  /**
   * 处理客户端消息
   */
  handleMessage(ws, message) {
    const { type, data } = message;

    switch (type) {
      case 'createRoom':
        this.createRoom(ws, data);
        break;

      case 'joinRoom':
        this.joinRoom(ws, data);
        break;

      case 'addFund':
        this.addFund(ws, data);
        break;

      case 'subtractFund':
        this.subtractFund(ws, data);
        break;

      case 'addTeaFee':
        this.addTeaFee(ws, data);
        break;

      case 'calculateSettlement':
        this.calculateSettlement(ws, data);
        break;

      default:
        console.log('未知消息类型:', type);
    }
  }

  /**
   * 创建房间
   */
  createRoom(ws, data) {
    const { name, playerName, playerCount = 2 } = data;

    const room = {
      id: this.generateId(),
      name,
      inviteCode: this.generateInviteCode(),
      playerCount,
      poolAmount: 0,
      operations: [],
      teaRecords: [],
      players: [{
        id: this.generateId(),
        name: playerName,
        isCreator: true,
        joinedAt: Date.now()
      }],
      createdAt: Date.now(),
      status: 'active'
    };

    this.rooms.set(room.id, room);

    // 广播给所有客户端
    this.broadcastToRoom(room.id, {
      type: 'roomCreated',
      data: { room }
    });

    // 发送给创建者
    ws.send(JSON.stringify({
      type: 'roomCreated',
      data: { room }
    }));

    console.log(`房间已创建: ${name} (${room.inviteCode})`);
  }

  /**
   * 加入房间
   */
  joinRoom(ws, data) {
    const { inviteCode, playerName } = data;

    const room = Array.from(this.rooms.values()).find(r => r.inviteCode === inviteCode);

    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在或邀请码错误' }
      }));
      return;
    }

    // 检查玩家是否已存在
    const existingPlayer = room.players.find(p => p.name === playerName);
    if (existingPlayer) {
      // 已存在，直接发送房间信息
      ws.send(JSON.stringify({
        type: 'roomJoined',
        data: { room }
      }));
      return;
    }

    // 添加新玩家
    const newPlayer = {
      id: this.generateId(),
      name: playerName,
      isCreator: false,
      joinedAt: Date.now()
    };

    room.players.push(newPlayer);
    this.currentRoom = room;

    // 广播给房间所有人
    this.broadcastToRoom(room.id, {
      type: 'playerJoined',
      data: { room, player: newPlayer }
    });

    // 发送给新玩家
    ws.send(JSON.stringify({
      type: 'roomJoined',
      data: { room }
    }));

    console.log(`玩家 ${playerName} 加入房间 ${room.name}`);
  }

  /**
   * 添加资金到池子
   */
  addFund(ws, data) {
    const { roomId, playerName, amount, description = '' } = data;

    const room = this.rooms.get(roomId);
    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在' }
      }));
      return;
    }

    const player = room.players.find(p => p.name === playerName);
    const playerId = player ? player.id : room.players[0].id;

    const operation = {
      id: this.generateId(),
      playerId,
      playerName,
      amount: parseFloat(amount),
      description,
      timestamp: Date.now()
    };

    room.operations.push(operation);
    room.poolAmount += operation.amount;

    // 广播给房间所有人
    this.broadcastToRoom(roomId, {
      type: 'fundAdded',
      data: { roomId, operation, poolAmount: room.poolAmount }
    });

    console.log(`资金已添加: ${amount}元, 当前池子: ${room.poolAmount}元`);
  }

  /**
   * 从池子取出资金
   */
  subtractFund(ws, data) {
    const { roomId, playerName, amount, description = '' } = data;

    const room = this.rooms.get(roomId);
    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在' }
      }));
      return;
    }

    const player = room.players.find(p => p.name === playerName);
    const playerId = player ? player.id : room.players[0].id;

    const operation = {
      id: this.generateId(),
      playerId,
      playerName,
      amount: -parseFloat(amount), // 负数表示取出
      description,
      timestamp: Date.now()
    };

    room.operations.push(operation);
    room.poolAmount += operation.amount;

    // 广播给房间所有人
    this.broadcastToRoom(roomId, {
      type: 'fundSubtracted',
      data: { roomId, operation, poolAmount: room.poolAmount }
    });

    console.log(`资金已取出: ${amount}元, 当前池子: ${room.poolAmount}元`);
  }

  /**
   * 添加茶水费
   */
  addTeaFee(ws, data) {
    const { roomId, playerName, amount, description = '' } = data;

    const room = this.rooms.get(roomId);
    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在' }
      }));
      return;
    }

    const teaRecord = {
      id: this.generateId(),
      playerName,
      amount: parseFloat(amount),
      description,
      timestamp: Date.now()
    };

    room.teaRecords.push(teaRecord);

    // 广播给房间所有人
    this.broadcastToRoom(roomId, {
      type: 'teaFeeAdded',
      data: { roomId, teaRecord }
    });

    console.log(`茶水费已添加: ${amount}元`);
  }

  /**
   * 计算结算
   */
  calculateSettlement(ws, data) {
    const { roomId } = data;

    const room = this.rooms.get(roomId);
    if (!room) {
      ws.send(JSON.stringify({
        type: 'error',
        data: { message: '房间不存在' }
      }));
      return;
    }

    // 茶水费总额
    const totalTeaFee = room.teaRecords.reduce((sum, r) => sum + r.amount, 0);
    const teaFeePerPlayer = totalTeaFee / room.players.length;

    // 计算结算结果
    const settlements = room.players.map(player => {
      // 该玩家的存取总额
      const playerOperations = room.operations.filter(o => o.playerId === player.id);
      const playerTotal = playerOperations.reduce((sum, o) => sum + o.amount, 0);

      return {
        playerId: player.id,
        playerName: player.name,
        operationTotal: playerTotal,
        teaFeeShare: teaFeePerPlayer,
        netAmount: playerTotal - teaFeePerPlayer
      };
    });

    const result = {
      roomId,
      settlements,
      poolAmount: room.poolAmount,
      totalTeaFee,
      teaFeePerPlayer,
      calculatedAt: Date.now()
    };

    // 广播给房间所有人
    this.broadcastToRoom(roomId, {
      type: 'settlementCalculated',
      data: result
    });

    console.log('结算已计算完成');
  }

  /**
   * 广播消息到房间所有客户端
   */
  broadcastToRoom(roomId, message) {
    const msg = JSON.stringify(message);

    this.wsServer.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    });
  }

  /**
   * 处理客户端断开
   */
  handleDisconnect(ws) {
    // 可以在这里处理断开逻辑，比如标记玩家离线
  }

  /**
   * 生成唯一ID
   */
  generateId() {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * 生成6位邀请码
   */
  generateInviteCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  /**
   * 停止服务器
   */
  stop() {
    if (this.wsServer) {
      this.wsServer.close();
    }
    if (this.httpServer) {
      this.httpServer.close();
    }
    console.log('服务器已停止');
  }
}

module.exports = EmbeddedServer;
