/**
 * 嵌入式服务器 v2
 * - HTTP 静态文件 + WebSocket 同端口
 * - 成员令牌鉴权：操作身份以服务端连接绑定为准，忽略客户端自报身份
 * - 房主权限：清零/解散仅房主可操作
 * - 金额校验：有限数、两位小数、(0, 1000000]，取出不得使流水池为负
 * - 断线宽限：非房主断线 60 秒内保留座位，重连自动回归
 * - 结算：茶水独立记账（不走流水池），净额 = 存取总额 + 垫付茶水 - 人均茶水
 * - 持久化：房间变更防抖落盘 JSON（原子写入），重启自动恢复
 */

const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const WebSocket = require("ws");

const PROTOCOL_VERSION = 2;
const MEMBER_GRACE_MS = 60 * 1000; // 非房主断线座位宽限
const ROOM_GC_MS = 10 * 60 * 1000; // 无人在线房间自动清除
const SAVE_DEBOUNCE_MS = 500;
const MAX_AMOUNT = 1000000;
const MAX_PLAYERS = 50;
const HEARTBEAT_MS = 30 * 1000;

let cordovaBridge = null;
try {
  cordovaBridge = require("cordova-bridge");
} catch (error) {
  // Local Node runs do not expose the Cordova bridge module.
}

function generateId() {
  return `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
}

function generateToken() {
  return crypto.randomBytes(24).toString("hex");
}

function generateInviteCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/** 金额校验：返回保留两位小数的正数，非法返回 null */
function sanitizeAmount(value) {
  const n = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(n) || n <= 0 || n > MAX_AMOUNT) {
    return null;
  }
  return n;
}

function clampText(value, max) {
  const s = String(value === undefined || value === null ? "" : value).trim();
  return s.slice(0, max);
}

/** 去掉成员上的瞬态字段（token / disconnectTimer），用于广播与落盘 */
function stripPlayer(player) {
  const { token, disconnectTimer, ...rest } = player;
  return rest;
}

function stripRoom(room) {
  return {
    ...room,
    players: (room.players || []).map(stripPlayer),
  };
}

function amountsEqual(a, b) {
  return Math.abs(a - b) < 0.005;
}

/** 解析查询串为对象（缺失的键为空字符串） */
function parseQuery(queryString) {
  const query = {};
  if (!queryString) return query;
  for (const pair of queryString.split("&")) {
    if (!pair) continue;
    const idx = pair.indexOf("=");
    const key = idx < 0 ? pair : pair.slice(0, idx);
    try {
      query[key] = decodeURIComponent(
        (idx < 0 ? "" : pair.slice(idx + 1)).replace(/\+/g, " "),
      );
    } catch (err) {
      query[key] = "";
    }
  }
  return query;
}

class EmbeddedServer {
  constructor() {
    this.httpServer = null;
    this.wsServer = null;
    this.heartbeatTimer = null;
    this.port = process.env.PORT ? parseInt(process.env.PORT, 10) : 19721;
    this.rooms = new Map();
    // 房间 → 已连接的客户端（用于按房间定向广播与在线判定）
    this.roomClients = new Map();
    // 无人在线房间的自动清除定时器
    this.roomGCTimers = new Map();
    // 房间落盘防抖定时器
    this.saveTimers = new Map();
    this.dataDir = process.env.SCORER_DATA_DIR
      ? path.resolve(process.env.SCORER_DATA_DIR)
      : path.join(__dirname, "data");
    this.staticRoot = this.resolveStaticRoot();
  }

  resolveStaticRoot() {
    const candidates = [
      path.join(__dirname, "dist"),
      path.join(__dirname, "../dist"),
      path.join(__dirname, ".."),
      path.join(process.cwd(), "dist"),
    ];

    for (const candidate of candidates) {
      if (fs.existsSync(path.join(candidate, "index.html"))) {
        return candidate;
      }
    }

    return candidates[0];
  }

  /**
   * 启动服务器
   */
  start() {
    try {
      this.loadRooms();

      // 重启后恢复的房间若无人接入，同样按 10 分钟无人在线自动清除
      for (const room of this.rooms.values()) {
        this.scheduleRoomGC(room.id);
      }

      // 创建 HTTP 服务器
      this.httpServer = http.createServer((req, res) => {
        this.handleHttpRequest(req, res);
      });

      // 创建 WebSocket 服务器
      this.wsServer = new WebSocket.Server({ server: this.httpServer });

      this.wsServer.on("connection", (ws, req) => {
        this.handleWebSocketConnection(ws, req);
      });

      // 心跳：清理僵死连接，让断线宽限/GC 按预期工作
      this.heartbeatTimer = setInterval(() => {
        if (!this.wsServer) return;
        this.wsServer.clients.forEach((ws) => {
          if (ws.isAlive === false) {
            ws.terminate();
            return;
          }
          ws.isAlive = false;
          try {
            ws.ping();
          } catch (err) {
            /* ignore */
          }
        });
      }, HEARTBEAT_MS);

      // 启动监听
      this.httpServer.listen(this.port, "0.0.0.0", () => {
        const serverInfo = this.getServerInfo();
        console.log("✅ 服务器已启动在端口", this.port);
        console.log("📝 访问地址: http://localhost:" + this.port);
        console.log(
          `📦 房间数据目录: ${this.dataDir}（已恢复 ${this.rooms.size} 个房间）`,
        );

        // 通知 Cordova 前端服务器已启动
        try {
          if (cordovaBridge && cordovaBridge.channel) {
            cordovaBridge.channel.post("server-started", serverInfo);
            console.log("已通知前端服务器启动成功");
          }
        } catch (err) {
          console.log(
            "无法通知前端（可能不在 nodejs-mobile 环境）:",
            err.message,
          );
        }
      });

      // 错误处理
      this.httpServer.on("error", (err) => {
        console.error("❌ HTTP 服务器错误:", err);
        process.exit(1);
      });

      return this.getServerInfo();
    } catch (err) {
      console.error("❌ 启动失败:", err);
      process.exit(1);
    }
  }

  /**
   * 获取服务器信息
   */
  getServerInfo(req = null) {
    const lanIp = this.getLanIp();
    const lanUrl =
      this.port === 80 ? `http://${lanIp}` : `http://${lanIp}:${this.port}`;

    // 部署在服务器/容器中时，优先使用请求的 Host 头（用户实际访问的地址），
    // 避免返回容器内网 IP 导致二维码分享地址不可用
    if (req && req.headers && req.headers.host) {
      const hostname = req.headers.host.replace(/:\d+$/, "");

      // 嵌入式（APK 内）场景：通过 localhost 访问时仍返回局域网地址，
      // 供房主分享给同一网络下的其他设备
      if (!/^(localhost|127\.0\.0\.1|::1|\[::1\])$/i.test(hostname)) {
        const forwardedProto = req.headers["x-forwarded-proto"];
        const protocol = forwardedProto
          ? forwardedProto.split(",")[0].trim()
          : "http";
        return {
          port: this.port,
          lanIp,
          lanUrl: `${protocol}://${req.headers.host}`,
          qrCodeUrl: `${protocol}://${req.headers.host}`,
        };
      }
    }

    return {
      port: this.port,
      lanIp,
      lanUrl,
      qrCodeUrl: lanUrl,
    };
  }

  getLanIp() {
    const interfaces = os.networkInterfaces();

    for (const networkEntries of Object.values(interfaces)) {
      for (const network of networkEntries || []) {
        const family =
          typeof network.family === "string"
            ? network.family
            : network.family === 4
              ? "IPv4"
              : "";

        if (!network.internal && family === "IPv4") {
          return network.address;
        }
      }
    }

    return "127.0.0.1";
  }

  /**
   * 处理 HTTP 请求
   */
  handleHttpRequest(req, res) {
    const urlPath = (req.url || "/").split("?")[0];

    // 房间状态管理页（只读；数据接口由 ADMIN_KEY 保护）
    if (urlPath === "/admin" || urlPath === "/admin/") {
      this.serveAdminPage(res);
      return;
    }

    // 处理 API 请求
    if (req.url.startsWith("/api/")) {
      this.handleApiRequest(req, res);
      return;
    }

    // 处理静态文件请求
    this.serveStaticFile(req, res);
  }

  /**
   * 房间状态页（server/admin.html）
   */
  serveAdminPage(res) {
    try {
      const html = fs.readFileSync(path.join(__dirname, "admin.html"), "utf8");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(html);
    } catch (err) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("admin.html not found");
    }
  }

  /**
   * 处理 API 请求（server-info + 管理接口；房间数据不再对外公开）
   */
  handleApiRequest(req, res) {
    const url = req.url.substring(5); // 移除 '/api/'
    const [path, queryString] = url.split("?");
    const query = parseQuery(queryString);

    res.setHeader("Content-Type", "application/json");
    // APP WebView（https://localhost 源）与外部工具跨域访问 API 必需；
    // 没有 CORS 头时，内嵌状态探测与测试连接的 HTTP 阶段会被浏览器拦截
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.writeHead(204);
      res.end();
      return;
    }

    switch (path) {
      case "server-info":
        const info = this.getServerInfo(req);
        res.writeHead(200);
        res.end(JSON.stringify(info));
        break;

      case "admin/rooms":
        this.handleAdminList(req, res, query);
        break;

      case "admin/room":
        this.handleAdminDetail(req, res, query);
        break;

      default:
        res.writeHead(404);
        res.end(JSON.stringify({ error: "Not found" }));
    }
  }

  /**
   * 管理接口：设置环境变量 ADMIN_KEY 后启用（只读，不含成员令牌）
   */
  isAdminEnabled() {
    return Boolean(process.env.ADMIN_KEY);
  }

  isAdminAuthorized(query, req) {
    const key = process.env.ADMIN_KEY;
    if (!key) return false;
    const provided = query.key || req.headers["x-admin-key"] || "";
    const a = Buffer.from(String(provided));
    const b = Buffer.from(key);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  denyAdmin(res, message, status = 401) {
    res.writeHead(status);
    res.end(JSON.stringify({ error: message }));
  }

  handleAdminList(req, res, query) {
    if (!this.isAdminEnabled()) {
      return this.denyAdmin(res, "管理接口未启用（服务器未设置 ADMIN_KEY）", 404);
    }
    if (!this.isAdminAuthorized(query, req)) {
      return this.denyAdmin(res, "管理密钥错误");
    }
    res.writeHead(200);
    res.end(
      JSON.stringify(
        Array.from(this.rooms.values()).map((room) =>
          this.getRoomSummary(room),
        ),
      ),
    );
  }

  handleAdminDetail(req, res, query) {
    if (!this.isAdminEnabled()) {
      return this.denyAdmin(res, "管理接口未启用（服务器未设置 ADMIN_KEY）", 404);
    }
    if (!this.isAdminAuthorized(query, req)) {
      return this.denyAdmin(res, "管理密钥错误");
    }
    const room = query.id ? this.rooms.get(query.id) : null;
    if (!room) {
      res.writeHead(404);
      res.end(JSON.stringify({ error: "房间不存在" }));
      return;
    }
    res.writeHead(200);
    res.end(JSON.stringify(this.getRoomDetail(room)));
  }

  /**
   * 房间摘要（脱敏：不含令牌，bot 不计入成员）
   */
  getRoomSummary(room) {
    const onlineIds = new Set();
    const clients = this.roomClients.get(room.id);
    if (clients) {
      for (const client of clients) {
        if (client.readyState === WebSocket.OPEN && client.playerId) {
          onlineIds.add(client.playerId);
        }
      }
    }

    let lastActivity = room.createdAt || 0;
    for (const op of room.operations || []) {
      if (op.timestamp > lastActivity) lastActivity = op.timestamp;
    }
    for (const rec of room.teaRecords || []) {
      if (rec.timestamp > lastActivity) lastActivity = rec.timestamp;
    }

    const players = (room.players || []).filter((p) => !p.isBot);
    const teaTotal =
      Math.round(
        (room.teaRecords || []).reduce((sum, r) => sum + r.amount, 0) * 100,
      ) / 100;

    return {
      id: room.id,
      name: room.name,
      inviteCode: room.inviteCode,
      status: room.status,
      poolAmount: room.poolAmount || 0,
      initialFund: room.initialFund || 0,
      playerCount: room.playerCount,
      players: players.map((p) => ({
        name: p.name,
        isCreator: Boolean(p.isCreator),
        online: onlineIds.has(p.id),
        joinedAt: p.joinedAt,
      })),
      onlineCount: players.filter((p) => onlineIds.has(p.id)).length,
      operationCount: (room.operations || []).length,
      teaCount: (room.teaRecords || []).length,
      teaTotal,
      lastActivity,
      createdAt: room.createdAt,
    };
  }

  /**
   * 房间详情：摘要 + 完整流水与茶水记录
   */
  getRoomDetail(room) {
    return {
      ...this.getRoomSummary(room),
      operations: (room.operations || []).slice(),
      teaRecords: (room.teaRecords || []).slice(),
    };
  }

  /**
   * 提供静态文件服务
   */
  serveStaticFile(req, res) {
    // 剥离查询串（如 /?back=1），只保留路径部分
    const urlPath = (req.url || "/").split("?")[0];
    // 请求根路径返回 index.html
    let filePath = urlPath === "/" ? "/index.html" : urlPath;

    // 安全检查：防止路径遍历攻击
    const safePath = path.normalize(filePath).replace(/^(\.\.[\/\\])+/g, "");
    const relativePath = safePath.replace(/^[/\\]+/, "");
    const fullPath = path.join(this.staticRoot, relativePath);

    fs.readFile(fullPath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("File not found");
        return;
      }

      // 设置正确的 Content-Type
      const ext = path.extname(fullPath);
      const contentTypes = {
        ".html": "text/html",
        ".js": "application/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".svg": "image/svg+xml",
      };

      res.setHeader(
        "Content-Type",
        contentTypes[ext] || "application/octet-stream",
      );
      // HTML 不缓存，确保发布新版后浏览器立即拿到最新构建
      if (ext === ".html") {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      }
      res.writeHead(200);
      res.end(data);
    });
  }

  /**
   * 处理 WebSocket 连接
   */
  handleWebSocketConnection(ws, req) {
    ws.isAlive = true;
    ws.on("pong", () => {
      ws.isAlive = true;
    });

    ws.on("message", (data) => {
      let message = null;
      try {
        message = JSON.parse(data);
      } catch (err) {
        return;
      }
      if (!message || typeof message.type !== "string") {
        return;
      }
      try {
        this.handleMessage(ws, message);
      } catch (err) {
        console.error("处理消息失败:", err);
        this.sendError(ws, "服务器处理请求失败，请重试");
      }
    });

    ws.on("close", () => {
      this.handleDisconnect(ws);
    });

    // 发送欢迎消息
    ws.send(
      JSON.stringify({
        type: "connected",
        data: { message: "已连接到服务器", protocolVersion: PROTOCOL_VERSION },
      }),
    );
  }

  send(ws, type, data) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, data }));
    }
  }

  sendError(ws, message, requestId) {
    this.send(
      ws,
      "error",
      requestId ? { message, requestId } : { message },
    );
  }

  /**
   * 将客户端绑定到房间（定向广播与在线判定用）
   */
  bindClientToRoom(ws, roomId, playerId, memberToken) {
    // 从旧房间解绑：否则旧房间 roomClients 残留该连接，导致
    // “始终有人在缬” → 10 分钟 GC 永不触发，且旧房间广播会串到新房间
    if (ws.roomId && ws.roomId !== roomId) {
      const oldClients = this.roomClients.get(ws.roomId);
      if (oldClients) {
        oldClients.delete(ws);
        if (oldClients.size === 0) {
          this.roomClients.delete(ws.roomId);
        }
      }
    }

    // 有人加入时取消房间的自动清除
    if (this.roomGCTimers.has(roomId)) {
      clearTimeout(this.roomGCTimers.get(roomId));
      this.roomGCTimers.delete(roomId);
    }

    // 同一成员的旧连接让位：解绑其房间信息，避免旧连接断开时误触发座位宽限
    const clients = this.roomClients.get(roomId);
    if (clients) {
      for (const client of clients) {
        if (client.playerId === playerId && client !== ws) {
          client.roomId = null;
          client.playerId = null;
          client.memberToken = null;
          clients.delete(client);
        }
      }
    }

    ws.roomId = roomId;
    ws.playerId = playerId;
    ws.memberToken = memberToken || null;
    if (!this.roomClients.has(roomId)) {
      this.roomClients.set(roomId, new Set());
    }
    this.roomClients.get(roomId).add(ws);
  }

  /**
   * 成员是否有活跃连接在线
   */
  isMemberOnline(roomId, playerId) {
    const clients = this.roomClients.get(roomId);
    if (!clients) return false;
    for (const client of clients) {
      if (client.playerId === playerId && client.readyState === WebSocket.OPEN) {
        return true;
      }
    }
    return false;
  }

  /**
   * 清除成员的断线宽限定时器
   */
  clearGraceTimer(member) {
    if (member && member.disconnectTimer) {
      clearTimeout(member.disconnectTimer);
      member.disconnectTimer = null;
    }
  }

  handleMessage(ws, message) {
    const { type, data } = message;

    switch (type) {
      case "createRoom":
        this.createRoom(ws, data || {});
        break;

      case "joinRoom":
        this.joinRoom(ws, data || {});
        break;

      case "leaveRoom":
        this.leaveRoom(ws);
        break;

      case "kickMember":
        this.kickMember(ws, data || {});
        break;

      case "addFund":
        this.addFund(ws, data || {});
        break;

      case "subtractFund":
        this.subtractFund(ws, data || {});
        break;

      case "addTeaFee":
        this.addTeaFee(ws, data || {});
        break;

      case "calculateSettlement":
        this.calculateSettlement(ws, data || {});
        break;

      case "dissolveRoom":
        this.dissolveRoom(ws, data || {});
        break;

      case "resetRoom":
        this.resetRoom(ws, data || {});
        break;

      default:
        this.sendError(ws, "未知消息类型");
    }
  }

  /**
   * 获取当前连接绑定的成员与房间；未绑定（未加入房间）返回空
   * 业务操作一律以此为准，不信任客户端自报身份
   */
  getBoundContext(ws, roomId) {
    if (!ws.roomId || !ws.playerId || !ws.memberToken) {
      return null;
    }
    if (roomId && ws.roomId !== roomId) {
      return null;
    }
    const room = this.rooms.get(ws.roomId);
    if (!room) {
      return null;
    }
    const member = room.players.find((p) => p.id === ws.playerId);
    if (!member || member.token !== ws.memberToken) {
      return null;
    }
    return { room, member };
  }

  /**
   * 创建房间
   */
  createRoom(ws, data) {
    // 同一连接已在其他房间时先离开（释放旧房间座位并启动 GC），
    // 避免旧房间残留成员/连接
    if (ws.roomId) {
      const prevRoom = this.rooms.get(ws.roomId);
      const prevMember =
        prevRoom && prevRoom.players.find((p) => p.id === ws.playerId);
      if (prevRoom && prevMember) {
        this.removeMember(prevRoom, prevMember);
        this.scheduleRoomGC(prevRoom.id);
      }
    }

    const name = clampText(data.name, 30);
    const playerName = clampText(data.playerName, 20);
    let playerCount = parseInt(data.playerCount, 10);
    if (!Number.isFinite(playerCount)) playerCount = 2;
    playerCount = Math.min(Math.max(playerCount, 2), MAX_PLAYERS);
    let initialFund = 0;
    if (
      data.initialFund !== undefined &&
      data.initialFund !== null &&
      data.initialFund !== ""
    ) {
      // 初始资金允许 0（不设初始资金）；金额上限与单笔记账一致
      const n = Math.round(Number(data.initialFund) * 100) / 100;
      if (!Number.isFinite(n) || n < 0 || n > MAX_AMOUNT) {
        this.sendError(ws, "初始资金格式不正确（0 - 1000000）");
        return;
      }
      initialFund = n;
    }

    if (!name) {
      this.sendError(ws, "请输入房间名称");
      return;
    }
    if (!playerName) {
      this.sendError(ws, "请输入你的昵称");
      return;
    }

    const creatorToken = generateToken();
    const room = {
      schema: PROTOCOL_VERSION,
      id: generateId(),
      name,
      inviteCode: this.generateUniqueInviteCode(),
      playerCount,
      initialFund,
      poolAmount: 0,
      operations: [],
      teaRecords: [],
      players: [
        {
          id: generateId(),
          name: playerName,
          isCreator: true,
          initialFund,
          joinedAt: Date.now(),
          token: creatorToken,
        },
        {
          id: "tea-bot",
          name: "茶水",
          isBot: true,
          isCreator: false,
          initialFund: 0,
          joinedAt: Date.now(),
        },
      ],
      createdAt: Date.now(),
      status: "active",
    };

    this.rooms.set(room.id, room);
    this.bindClientToRoom(ws, room.id, room.players[0].id, creatorToken);
    this.saveRoom(room);

    // 只发送给创建者（不需要广播，因为只有创建者在房间里）
    this.send(ws, "roomCreated", {
      room: stripRoom(room),
      yourId: room.players[0].id,
      yourToken: creatorToken,
    });
  }

  generateUniqueInviteCode() {
    for (let i = 0; i < 20; i++) {
      const code = generateInviteCode();
      const exists = Array.from(this.rooms.values()).some(
        (r) => r.inviteCode === code,
      );
      if (!exists) {
        return code;
      }
    }
    return generateInviteCode() + Date.now().toString(36).slice(-2).toUpperCase();
  }

  /**
   * 加入房间
   * 身份规则：
   * 1. 携带 playerId + memberToken 且校验通过 → 本人重连
   * 2. 携带 playerId、服务器无 token 记录（重启后）且昵称一致 → 本人重连
   * 3. 无有效身份：昵称与在线成员重复 → 拒绝（防冒名）
   * 4. 昵称与离线成员一致 → 认领离线座位（重签 token，保留历史）
   * 5. 其余 → 作为新成员加入（受人数上限约束）
   */
  joinRoom(ws, data) {
    const inviteCode = clampText(data.inviteCode, 12).toUpperCase();
    const playerName = clampText(data.playerName, 20);
    const { playerId, memberToken } = data;

    const room = Array.from(this.rooms.values()).find(
      (r) => r.inviteCode === inviteCode,
    );

    if (!room) {
      this.sendError(ws, "房间不存在或邀请码错误");
      return;
    }

    if (room.status === "dissolved") {
      this.sendError(ws, "房间已解散");
      return;
    }

    if (!playerName) {
      this.sendError(ws, "请输入你的昵称");
      return;
    }

    // 同一连接同时只在一个房间：加入新房间前先离开旧房间
    if (ws.roomId && ws.roomId !== room.id) {
      const prevRoom = this.rooms.get(ws.roomId);
      const prevMember =
        prevRoom && prevRoom.players.find((p) => p.id === ws.playerId);
      if (prevRoom && prevMember) {
        this.removeMember(prevRoom, prevMember);
        this.scheduleRoomGC(prevRoom.id);
      }
    }

    // 1) 本人重连（token 校验）
    if (playerId) {
      const ownMember = room.players.find((p) => p.id === playerId);
      if (ownMember && !ownMember.isBot) {
        const tokenValid =
          ownMember.token && memberToken && ownMember.token === memberToken;
        const tokenMissingReclaim =
          !ownMember.token && ownMember.name === playerName;

        if (tokenValid || tokenMissingReclaim) {
          const token = tokenValid ? ownMember.token : generateToken();
          if (!tokenValid) {
            ownMember.token = token;
          }
          this.clearGraceTimer(ownMember);
          this.bindClientToRoom(ws, room.id, ownMember.id, token);
          this.send(ws, "roomJoined", {
            room: stripRoom(room),
            yourId: ownMember.id,
            yourToken: token,
            rejoined: true,
          });
          return;
        }
      }
    }

    // 2) 昵称占用检查
    const sameNameMember = room.players.find(
      (p) => p.name === playerName && !p.isBot,
    );
    if (sameNameMember) {
      if (this.isMemberOnline(room.id, sameNameMember.id)) {
        this.sendError(
          ws,
          `昵称「${playerName}」已有人在用，请换一个昵称`,
        );
        return;
      }

      // 3) 认领离线座位（保留成员 ID 与历史），重签 token
      const token = generateToken();
      sameNameMember.token = token;
      this.clearGraceTimer(sameNameMember);
      this.bindClientToRoom(ws, room.id, sameNameMember.id, token);
      this.saveRoom(room);
      this.send(ws, "roomJoined", {
        room: stripRoom(room),
        yourId: sameNameMember.id,
        yourToken: token,
        rejoined: true,
      });
      return;
    }

    // 4) 新成员加入（人数不含茶水bot）
    const realPlayerCount = room.players.filter((p) => !p.isBot).length;
    if (realPlayerCount >= room.playerCount) {
      this.sendError(ws, "房间人数已满");
      return;
    }

    const token = generateToken();
    const newPlayer = {
      id: generateId(),
      name: playerName,
      isCreator: false,
      initialFund: room.initialFund,
      joinedAt: Date.now(),
      token,
    };

    room.players.push(newPlayer);
    this.bindClientToRoom(ws, room.id, newPlayer.id, token);
    this.saveRoom(room);

    // 先发送给新玩家
    this.send(ws, "roomJoined", {
      room: stripRoom(room),
      yourId: newPlayer.id,
      yourToken: token,
      rejoined: false,
    });

    // 广播给房间内其他玩家，通知有新玩家加入
    this.broadcastToRoom(room.id, {
      type: "playerJoined",
      data: { room: stripRoom(room), player: stripPlayer(newPlayer) },
    });
  }

  /**
   * 添加资金到池子
   */
  addFund(ws, data) {
    const requestId = clampText(data.requestId, 64) || undefined;
    const ctx = this.getBoundContext(ws, data.roomId);
    if (!ctx) {
      this.sendError(ws, "请先加入房间", requestId);
      return;
    }

    const amount = sanitizeAmount(data.amount);
    if (amount === null) {
      this.sendError(ws, "请输入有效金额（0.01 - 1000000）", requestId);
      return;
    }

    const { room, member } = ctx;
    const operation = {
      id: generateId(),
      playerId: member.id,
      playerName: member.name,
      amount,
      description: clampText(data.description, 50) || "存入资金",
      timestamp: Date.now(),
    };

    room.operations.push(operation);
    room.poolAmount = Math.round((room.poolAmount + amount) * 100) / 100;
    this.saveRoom(room);

    this.broadcastToRoom(room.id, {
      type: "fundAdded",
      data: {
        roomId: room.id,
        operation,
        poolAmount: room.poolAmount,
        room: stripRoom(room),
        requestId,
      },
    });
  }

  /**
   * 从池子取出资金
   */
  subtractFund(ws, data) {
    const requestId = clampText(data.requestId, 64) || undefined;
    const ctx = this.getBoundContext(ws, data.roomId);
    if (!ctx) {
      this.sendError(ws, "请先加入房间", requestId);
      return;
    }

    const amount = sanitizeAmount(data.amount);
    if (amount === null) {
      this.sendError(ws, "请输入有效金额（0.01 - 1000000）", requestId);
      return;
    }

    const { room, member } = ctx;
    if (amount > room.poolAmount && !amountsEqual(amount, room.poolAmount)) {
      this.sendError(
        ws,
        `取出金额超过流水池余额（当前 ${room.poolAmount.toFixed(2)} 元）`,
        requestId,
      );
      return;
    }

    const operation = {
      id: generateId(),
      playerId: member.id,
      playerName: member.name,
      amount: -amount, // 负数表示取出
      description: clampText(data.description, 50) || "取出资金",
      timestamp: Date.now(),
    };

    room.operations.push(operation);
    room.poolAmount = Math.round((room.poolAmount - amount) * 100) / 100;
    this.saveRoom(room);

    this.broadcastToRoom(room.id, {
      type: "fundSubtracted",
      data: {
        roomId: room.id,
        operation,
        poolAmount: room.poolAmount,
        room: stripRoom(room),
        requestId,
      },
    });
  }

  /**
   * 添加茶水费（独立记账，不进流水池；结算时按真实人数均摊）
   */
  addTeaFee(ws, data) {
    const requestId = clampText(data.requestId, 64) || undefined;
    const ctx = this.getBoundContext(ws, data.roomId);
    if (!ctx) {
      this.sendError(ws, "请先加入房间", requestId);
      return;
    }

    const amount = sanitizeAmount(data.amount);
    if (amount === null) {
      this.sendError(ws, "请输入有效金额（0.01 - 1000000）", requestId);
      return;
    }

    const { room, member } = ctx;
    // 支付玩家：默认当前操作者，可指定房间内其他成员（代付场景）
    let payer = member;
    const requestedPayer = clampText(data.playerName, 20);
    if (requestedPayer && requestedPayer !== member.name) {
      const target = room.players.find(
        (p) => p.name === requestedPayer && !p.isBot,
      );
      if (!target) {
        this.sendError(ws, "支付玩家不存在", requestId);
        return;
      }
      payer = target;
    }

    const teaRecord = {
      id: generateId(),
      playerId: payer.id,
      playerName: payer.name,
      amount,
      description: clampText(data.description, 50) || "茶水费",
      timestamp: Date.now(),
    };

    room.teaRecords.push(teaRecord);
    this.saveRoom(room);

    const teaTotal =
      Math.round(
        room.teaRecords.reduce((sum, r) => sum + r.amount, 0) * 100,
      ) / 100;

    this.broadcastToRoom(room.id, {
      type: "teaFeeAdded",
      data: {
        roomId: room.id,
        teaRecord,
        teaTotal,
        room: stripRoom(room),
        requestId,
      },
    });
  }

  /**
   * 计算结算（全员广播，只读操作）
   * 口径：净额 = 存取总额 + 本人垫付茶水 - 人均茶水
   * （茶水不走流水池：垫付者最终从其他人的均摊中收回）
   */
  calculateSettlement(ws, data) {
    const ctx = this.getBoundContext(ws, data.roomId);
    if (!ctx) {
      this.sendError(ws, "请先加入房间");
      return;
    }

    const { room } = ctx;
    const realPlayers = room.players.filter((p) => !p.isBot);
    if (realPlayers.length === 0) {
      this.sendError(ws, "房间内没有成员");
      return;
    }

    const totalTeaFee =
      Math.round(
        room.teaRecords.reduce((sum, r) => sum + r.amount, 0) * 100,
      ) / 100;
    const teaFeePerPlayer = totalTeaFee / realPlayers.length;

    const settlements = realPlayers.map((player) => {
      const operationTotal =
        Math.round(
          room.operations
            .filter((o) => o.playerId === player.id)
            .reduce((sum, o) => sum + o.amount, 0) * 100,
        ) / 100;
      const teaPaid =
        Math.round(
          room.teaRecords
            .filter((r) => r.playerId === player.id)
            .reduce((sum, r) => sum + r.amount, 0) * 100,
        ) / 100;

      return {
        playerId: player.id,
        playerName: player.name,
        operationTotal,
        teaPaid,
        teaFeeShare: teaFeePerPlayer,
        netAmount:
          Math.round((operationTotal + teaPaid - teaFeePerPlayer) * 100) / 100,
      };
    });

    this.broadcastToRoom(room.id, {
      type: "settlementCalculated",
      data: {
        roomId: room.id,
        settlements,
        poolAmount: room.poolAmount,
        totalTeaFee,
        teaFeePerPlayer,
        calculatedAt: Date.now(),
      },
    });
  }

  /**
   * 解散房间（仅房主）
   */
  dissolveRoom(ws, data) {
    const ctx = this.getBoundContext(ws, data.roomId);
    if (!ctx) {
      this.sendError(ws, "请先加入房间");
      return;
    }
    const { room, member } = ctx;

    if (!member.isCreator) {
      this.sendError(ws, "只有房主可以解散房间");
      return;
    }

    room.status = "dissolved";
    this.broadcastToRoom(room.id, {
      type: "roomDissolved",
      data: { roomId: room.id, inviteCode: room.inviteCode },
    });

    this.disposeRoom(room.id);
    this.deleteRoomFile(room.id);
  }

  /**
   * 清零房间（仅房主）：清空流水与茶水，保留房间和成员
   */
  resetRoom(ws, data) {
    const ctx = this.getBoundContext(ws, data.roomId);
    if (!ctx) {
      this.sendError(ws, "请先加入房间");
      return;
    }
    const { room, member } = ctx;

    if (!member.isCreator) {
      this.sendError(ws, "只有房主可以清零房间");
      return;
    }

    room.poolAmount = 0;
    room.initialFund = 0;
    room.operations = [];
    room.teaRecords = [];
    // 就地更新，保留成员的 token 与宽限定时器
    room.players.forEach((player) => {
      player.initialFund = 0;
    });
    this.saveRoom(room);

    this.broadcastToRoom(room.id, {
      type: "roomReset",
      data: { room: stripRoom(room) },
    });
  }

  /**
   * 广播消息到房间所有客户端
   */
  broadcastToRoom(roomId, message) {
    const msg = JSON.stringify(message);
    const clients = this.roomClients.get(roomId);
    if (!clients) return;

    for (const client of Array.from(clients)) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      } else {
        clients.delete(client);
      }
    }
  }

  /**
   * 将客户端从房间解绑
   */
  unbindClient(ws) {
    if (!ws.roomId) return;
    const clients = this.roomClients.get(ws.roomId);
    if (clients) {
      clients.delete(ws);
      if (clients.size === 0) {
        this.roomClients.delete(ws.roomId);
      }
    }
    ws.roomId = null;
    ws.playerId = null;
    ws.memberToken = null;
  }

  /**
   * 无人在线的房间 10 分钟后自动清除（防止房间与邀请码被永久占用）
   */
  scheduleRoomGC(roomId) {
    const clients = this.roomClients.get(roomId);
    if (clients && clients.size > 0) return;
    if (this.roomGCTimers.has(roomId)) return;
    if (!this.rooms.has(roomId)) return;

    const timer = setTimeout(() => {
      this.roomGCTimers.delete(roomId);
      const clientsNow = this.roomClients.get(roomId);
      const room = this.rooms.get(roomId);
      if (room && (!clientsNow || clientsNow.size === 0)) {
        this.disposeRoom(roomId);
        this.deleteRoomFile(roomId);
        console.log(
          `房间 ${room.name} (${room.inviteCode}) 无人在线超过10分钟，已自动清除`,
        );
      }
    }, ROOM_GC_MS);
    this.roomGCTimers.set(roomId, timer);
  }

  /**
   * 释放座位并广播（退出/踢出/宽限超时时调用）
   */
  removeMember(room, member, opts = {}) {
    this.clearGraceTimer(member);
    room.players = room.players.filter((p) => p.id !== member.id);

    // 房主离开时把房主身份移交给最早加入的剩余玩家
    if (member.isCreator) {
      const nextOwner = room.players
        .filter((p) => !p.isBot)
        .sort((a, b) => a.joinedAt - b.joinedAt)[0];
      if (nextOwner) {
        nextOwner.isCreator = true;
        console.log(`房主已离开，房主身份移交给 ${nextOwner.name}`);
      }
    }

    this.saveRoom(room);
    this.broadcastToRoom(room.id, {
      type: "playerLeft",
      data: {
        room: stripRoom(room),
        player: stripPlayer(member),
        kicked: Boolean(opts.kicked),
      },
    });

    // 最后一个真实成员离开：房间已无意义，立即释放邀请码
    if (room.players.filter((p) => !p.isBot).length === 0) {
      this.disposeRoom(room.id);
      this.deleteRoomFile(room.id);
      console.log(`房间 ${room.name} (${room.inviteCode}) 已无成员，删除`);
    }
  }

  /**
   * 处理客户端断开：
   * - 房主断开：座位保留，等待重连
   * - 普通成员断开：60 秒宽限期内可自动回归，超时释放座位
   */
  handleDisconnect(ws) {
    const roomId = ws.roomId;

    if (!roomId || !ws.playerId) {
      this.unbindClient(ws);
      return;
    }

    const room = this.rooms.get(roomId);
    const member = room && room.players.find((p) => p.id === ws.playerId);
    this.unbindClient(ws);

    if (!room || !member) {
      this.scheduleRoomGC(roomId);
      return;
    }

    // 该成员还有其他活跃连接（多标签页/新连接已接管）时不进入宽限
    if (this.isMemberOnline(room.id, member.id)) {
      return;
    }

    if (member.isCreator) {
      // 房主座位长期保留，等待重连
      console.log(`房主 ${member.name} 断开连接，座位保留等待重连`);
      this.scheduleRoomGC(room.id);
      return;
    }

    console.log(`成员 ${member.name} 断开连接，${MEMBER_GRACE_MS / 1000}s 宽限期内可重连`);
    this.clearGraceTimer(member);
    member.disconnectTimer = setTimeout(() => {
      member.disconnectTimer = null;
      const roomNow = this.rooms.get(room.id);
      const memberNow =
        roomNow && roomNow.players.find((p) => p.id === member.id);
      if (!roomNow || !memberNow) return;
      if (this.isMemberOnline(roomNow.id, memberNow.id)) return;

      console.log(`成员 ${memberNow.name} 宽限期结束，释放座位`);
      this.removeMember(roomNow, memberNow);
      this.scheduleRoomGC(roomNow.id);
    }, MEMBER_GRACE_MS);

    this.scheduleRoomGC(room.id);
  }

  /**
   * 房主移出成员（仅房主）：定向通知被移出者，再广播离开
   */
  kickMember(ws, data) {
    const ctx = this.getBoundContext(ws, data.roomId);
    if (!ctx) {
      this.sendError(ws, "请先加入房间");
      return;
    }
    const { room, member } = ctx;

    if (!member.isCreator) {
      this.sendError(ws, "只有房主可以移出成员");
      return;
    }

    const target = room.players.find(
      (p) => p.id === data.playerId && !p.isBot,
    );
    if (!target) {
      this.sendError(ws, "成员不存在或已离开");
      return;
    }
    if (target.isCreator) {
      this.sendError(ws, "不能移出房主");
      return;
    }
    if (target.id === member.id) {
      this.sendError(ws, "不能移出自己");
      return;
    }

    // 定向通知被移出成员的所有在线连接，并解除房间绑定（不再接收本房间广播，也不阻塞 GC）
    const clients = this.roomClients.get(room.id);
    if (clients) {
      for (const client of Array.from(clients)) {
        if (client.playerId === target.id) {
          if (client.readyState === WebSocket.OPEN) {
            this.send(client, "kicked", { roomId: room.id, by: member.name });
          }
          this.unbindClient(client);
        }
      }
    }

    console.log(`房主 ${member.name} 将成员 ${target.name} 移出房间`);
    this.removeMember(room, target, { kicked: true });
  }

  /**
   * 主动退出房间
   */
  leaveRoom(ws) {
    if (!ws.roomId || !ws.playerId) {
      this.unbindClient(ws);
      return;
    }

    const room = this.rooms.get(ws.roomId);
    const member = room && room.players.find((p) => p.id === ws.playerId);
    this.unbindClient(ws);

    if (room && member) {
      this.removeMember(room, member);
      this.scheduleRoomGC(room.id);
    }
  }

  /**
   * 从内存中移除房间并清理定时器
   */
  disposeRoom(roomId) {
    if (this.roomGCTimers.has(roomId)) {
      clearTimeout(this.roomGCTimers.get(roomId));
      this.roomGCTimers.delete(roomId);
    }
    if (this.saveTimers.has(roomId)) {
      clearTimeout(this.saveTimers.get(roomId));
      this.saveTimers.delete(roomId);
    }
    const room = this.rooms.get(roomId);
    if (room) {
      room.players.forEach((p) => this.clearGraceTimer(p));
    }
    this.rooms.delete(roomId);
    this.roomClients.delete(roomId);
  }

  /**
   * 持久化：房间变更防抖落盘（临时文件 + 原子重命名）
   */
  saveRoom(room) {
    if (!room || room.status !== "active") return;
    if (this.saveTimers.has(room.id)) {
      clearTimeout(this.saveTimers.get(room.id));
    }
    this.saveTimers.set(
      room.id,
      setTimeout(() => {
        this.saveTimers.delete(room.id);
        this.writeRoomFile(room);
      }, SAVE_DEBOUNCE_MS),
    );
  }

  writeRoomFile(room) {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const filePath = path.join(this.dataDir, `${room.id}.json`);
      const tmpPath = `${filePath}.tmp`;
      const payload = {
        ...stripRoom(room),
        // token 不落盘：重启后通过「昵称认领离线座位」恢复身份
        players: (room.players || []).map((p) => {
          const { token, disconnectTimer, ...rest } = p;
          return rest;
        }),
      };
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf8");
      fs.renameSync(tmpPath, filePath);
    } catch (err) {
      console.error("房间数据保存失败:", err.message);
    }
  }

  deleteRoomFile(roomId) {
    try {
      const filePath = path.join(this.dataDir, `${roomId}.json`);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (err) {
      console.error("房间数据删除失败:", err.message);
    }
  }

  /**
   * 启动时恢复落盘房间（仅识别 schema: 2，旧格式自动忽略）
   */
  loadRooms() {
    let files = [];
    try {
      if (!fs.existsSync(this.dataDir)) {
        return;
      }
      files = fs.readdirSync(this.dataDir).filter((f) => f.endsWith(".json"));
    } catch (err) {
      console.error("读取房间数据目录失败:", err.message);
      return;
    }

    for (const file of files) {
      try {
        const raw = fs.readFileSync(path.join(this.dataDir, file), "utf8");
        const room = JSON.parse(raw);
        if (room && room.schema === PROTOCOL_VERSION && room.id && room.inviteCode) {
          room.players = (room.players || []).map((p) => ({
            ...p,
            token: undefined,
            disconnectTimer: null,
          }));
          this.rooms.set(room.id, room);
        }
      } catch (err) {
        console.error(`跳过无效房间数据文件 ${file}:`, err.message);
      }
    }
  }

  /**
   * 停止服务器
   */
  stop() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.wsServer) {
      this.wsServer.close();
    }
    if (this.httpServer) {
      this.httpServer.close();
    }
    console.log("服务器已停止");
  }
}

// 当直接运行此文件时，自动启动服务器
if (require.main === module) {
  const server = new EmbeddedServer();
  server.start();

  process.on("SIGINT", () => {
    server.stop();
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    server.stop();
    process.exit(0);
  });
}

module.exports = EmbeddedServer;
