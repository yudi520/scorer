#!/usr/bin/env node
/**
 * v2 协议冒烟测试
 * 用法：
 *   1. 启动服务器（示例端口 19729，独立数据目录）：
 *      PORT=19729 SCORER_DATA_DIR=./tmp-smoke-data node server/embedded-server.js
 *   2. 第一阶段：node scripts/smoke-test.js phase1
 *   3. 重启服务器（同一数据目录）
 *   4. 第二阶段：node scripts/smoke-test.js phase2
 */

const WebSocket = require("ws");
const fs = require("fs");
const path = require("path");

const BASE = process.env.SCORER_WS || "ws://127.0.0.1:19729";
const HTTP_BASE = process.env.SCORER_HTTP || "http://127.0.0.1:19729";
const DATA_DIR = process.env.SCORER_DATA_DIR || path.join(__dirname, "../tmp-smoke-data");
const ADMIN_KEY = process.env.ADMIN_KEY || "smoke-key";

const phase = process.argv[2] || "phase1";
let failures = 0;

function ok(cond, label) {
  if (cond) {
    console.log(`  ✅ ${label}`);
  } else {
    failures += 1;
    console.error(`  ❌ ${label}`);
  }
}

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE);
    ws.on("open", () => resolve(ws));
    ws.on("error", reject);
  });
}

function send(ws, type, data) {
  ws.send(JSON.stringify({ type, data }));
}

function waitMsg(ws, type, timeout = 5000) {
  return new Promise((resolve, reject) => {
    let lastMsg = null;
    const timer = setTimeout(() => {
      reject(
        new Error(
          `timeout waiting ${type}` +
            (lastMsg ? `（最后收到: ${JSON.stringify(lastMsg).slice(0, 200)}）` : "（无任何消息）"),
        ),
      );
    }, timeout);
    const handler = (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch (err) {
        return;
      }
      lastMsg = msg;
      if (msg.type === type) {
        clearTimeout(timer);
        ws.off("message", handler);
        resolve(msg.data);
      }
    };
    ws.on("message", handler);
  });
}

function close(ws) {
  return new Promise((resolve) => {
    if (!ws) return resolve();
    if (ws.readyState === WebSocket.OPEN) {
      ws.on("close", resolve);
      ws.close();
    } else {
      resolve();
    }
  });
}

async function phase1() {
  console.log(`== phase1 against ${BASE} ==`);

  // 1. 创建房间
  const creator = await connect();
  const created = await (async () => {
    send(creator, "createRoom", { name: "冒烟房", playerName: "房主", playerCount: 4, initialFund: 0 });
    return waitMsg(creator, "roomCreated");
  })();
  const code = created.room.inviteCode;
  const creatorId = created.yourId;
  ok(!!created.yourToken, "创建返回成员令牌");
  ok(!JSON.stringify(created.room).includes(created.yourToken), "广播房间快照不含令牌");

  // 2. 玩家加入
  const p2 = await connect();
  send(p2, "joinRoom", { inviteCode: code, playerName: "小明" });
  const joined = await waitMsg(p2, "roomJoined");
  const p2Id = joined.yourId;
  const p2Token = joined.yourToken;
  ok(!!p2Token, "加入返回成员令牌");
  const playerJoined = await waitMsg(creator, "playerJoined");
  ok(playerJoined.player.name === "小明", "房主收到 playerJoined 广播");

  // 3. 正常存入：身份以服务端绑定为准；广播回带 requestId 供客户端确认
  send(p2, "addFund", {
    roomId: created.room.id,
    playerName: "小明",
    amount: 100,
    requestId: "req-dep1",
  });
  let fundAdded = await waitMsg(creator, "fundAdded");
  await waitMsg(p2, "fundAdded");
  ok(fundAdded.requestId === "req-dep1", "广播回带 requestId");
  ok(fundAdded.operation.playerName === "小明", "存入记到绑定身份");
  ok(fundAdded.poolAmount === 100, "流水池 = 100");

  // 4. 伪造他人名义记账 → 仍记到绑定身份
  send(p2, "addFund", { roomId: created.room.id, playerName: "房主", amount: 50, description: "伪造" });
  fundAdded = await waitMsg(creator, "fundAdded");
  ok(fundAdded.operation.playerName === "小明", "伪造 playerName 无效");
  ok(fundAdded.poolAmount === 150, "流水池 = 150");

  // 5. 非法金额
  send(p2, "addFund", { roomId: created.room.id, amount: -5 });
  const amountError = await waitMsg(p2, "error");
  ok(/有效金额/.test(amountError.message), "负数金额被拒");

  // 6. 超额取出被拒（超出余额，错误回带 requestId）+ 正常取出
  send(p2, "subtractFund", { roomId: created.room.id, amount: 151, requestId: "req-ovb" });
  const overError = await waitMsg(p2, "error");
  ok(/余额/.test(overError.message), "超额取出被拒");
  ok(overError.requestId === "req-ovb", "错误回包回带 requestId");
  send(p2, "subtractFund", { roomId: created.room.id, amount: 40, requestId: "req-sub1" });
  const fundSub = await waitMsg(creator, "fundSubtracted");
  await waitMsg(p2, "fundSubtracted");
  ok(fundSub.requestId === "req-sub1", "取出广播回带 requestId");
  ok(fundSub.poolAmount === 110, "取出 40 后流水池 = 110");

  // 7. 茶水费（回带 requestId）
  send(p2, "addTeaFee", { roomId: created.room.id, amount: 30, description: "茶水", requestId: "req-tea1" });
  const tea = await waitMsg(creator, "teaFeeAdded");
  ok(tea.teaTotal === 30, "茶水总额 = 30");
  ok(tea.requestId === "req-tea1", "茶水广播回带 requestId");
  ok(tea.room.poolAmount === 110, "茶水不进流水池");

  // 8. 非房主权限
  send(p2, "resetRoom", { roomId: created.room.id });
  const resetErr = await waitMsg(p2, "error");
  ok(/房主/.test(resetErr.message), "非房主清零被拒");
  send(p2, "dissolveRoom", { roomId: created.room.id });
  const dissolveErr = await waitMsg(p2, "error");
  ok(/房主/.test(dissolveErr.message), "非房主解散被拒");

  send(p2, "kickMember", { roomId: created.room.id, playerId: creatorId });
  const kickErr = await waitMsg(p2, "error");
  ok(/房主/.test(kickErr.message), "非房主移出成员被拒");

  // 9. 结算：净额 = 存取 + 垫付茶水 - 人均茶水
  send(creator, "calculateSettlement", { roomId: created.room.id });
  const settle = await waitMsg(creator, "settlementCalculated");
  await waitMsg(p2, "settlementCalculated");
  const ming = settle.settlements.find((s) => s.playerName === "小明");
  const host = settle.settlements.find((s) => s.playerName === "房主");
  ok(settle.teaFeePerPlayer === 15, "人均茶水 = 15（不含茶水bot）");
  ok(ming.netAmount === 125, "小明净额 = (100+50-40)+30-15 = 125");
  ok(host.netAmount === -15, "房主净额 = -15");
  ok(
    Math.abs(settle.settlements.reduce((s, x) => s + x.netAmount, 0) - settle.poolAmount) < 0.005,
    "净额合计 = 流水池",
  );

  // 10. 在线昵称冲突被拒
  const p3 = await connect();
  send(p3, "joinRoom", { inviteCode: code, playerName: "小明" });
  const dupErr = await waitMsg(p3, "error");
  ok(/昵称/.test(dupErr.message), "在线昵称冲突被拒");
  await close(p3);

  // 11. 断线宽限：p2 断开后立即凭令牌重连
  const roomId = created.room.id;
  await close(p2);
  const p2b = await connect();
  send(p2b, "joinRoom", {
    inviteCode: code,
    playerName: "小明",
    playerId: p2Id,
    memberToken: p2Token,
  });
  const rejoined = await waitMsg(p2b, "roomJoined");
  ok(rejoined.rejoined === true && rejoined.yourId === p2Id, "令牌重连恢复原座位");
  ok(rejoined.room.players.some((p) => p.name === "小明"), "宽限期内座位保留");

  // 12. 等待落盘（防抖 500ms）
  await new Promise((r) => setTimeout(r, 1000));
  const roomFile = path.join(DATA_DIR, `${roomId}.json`);
  ok(fs.existsSync(roomFile), "房间数据已落盘");
  const saved = JSON.parse(fs.readFileSync(roomFile, "utf8"));
  ok(saved.schema === 2 && saved.poolAmount === 110, "落盘内容为 v2 格式且流水池 = 110");
  ok(!JSON.stringify(saved).includes(p2Token), "令牌不落盘");

  await close(creator);
  await close(p2b);

  console.log(failures === 0 ? "== phase1 全部通过 ==" : `== phase1 失败 ${failures} 项 ==`);
  process.exit(failures === 0 ? 0 : 1);
}

async function phase2() {
  console.log(`== phase2 against ${BASE} ==`);

  // 找到落盘房间
  const files = fs.existsSync(DATA_DIR) ? fs.readdirSync(DATA_DIR).filter((f) => f.endsWith(".json")) : [];
  ok(files.length === 1, "重启后数据目录保留 1 个房间文件");
  if (files.length !== 1) {
    console.error("数据目录异常，终止 phase2");
    process.exit(1);
  }
  const saved = JSON.parse(fs.readFileSync(path.join(DATA_DIR, files[0]), "utf8"));
  const code = saved.inviteCode;
  const roomId = saved.id;

  // 1. 重启后凭昵称认领座位（token 不落盘）
  const p2 = await connect();
  send(p2, "joinRoom", { inviteCode: code, playerName: "小明" });
  const joined = await waitMsg(p2, "roomJoined");
  ok(joined.rejoined === true, "重启后凭昵称认领离线座位");
  ok(joined.room.poolAmount === 110, "流水池恢复 = 110");
  ok(joined.room.operations.length === 3, "流水记录恢复 3 条");
  ok(joined.room.teaRecords.length === 1, "茶水记录恢复 1 条");
  const p2Id = joined.yourId;
  const p2Token = joined.yourToken;

  // 2. 房主认领并验证权限仍生效
  const creator = await connect();
  send(creator, "joinRoom", { inviteCode: code, playerName: "房主" });
  const creatorJoined = await waitMsg(creator, "roomJoined");
  const host = creatorJoined.room.players.find((p) => p.name === "房主");
  ok(host && host.isCreator, "房主身份恢复");

  // 2.5 管理接口（ADMIN_KEY 由环境变量提供）
  const noKey = await fetch(`${HTTP_BASE}/api/admin/rooms`);
  ok(noKey.status === 401, "管理接口无密钥被拒");
  const wrongKey = await fetch(`${HTTP_BASE}/api/admin/rooms?key=wrong-key`);
  ok(wrongKey.status === 401, "管理接口错误密钥被拒");
  const adminList = await (
    await fetch(`${HTTP_BASE}/api/admin/rooms?key=${ADMIN_KEY}`)
  ).json();
  ok(Array.isArray(adminList) && adminList.length === 1, "管理密钥正确可列出房间");
  if (adminList.length === 1) {
    const s = adminList[0];
    ok(s.inviteCode === code && s.poolAmount === 110, "房间摘要数据正确");
    ok(Array.isArray(s.players) && s.players.length === 2, "成员列表正确（不含 bot）");
    ok(!JSON.stringify(adminList).includes("token"), "管理接口不含令牌字段");
    const detail = await (
      await fetch(`${HTTP_BASE}/api/admin/room?key=${ADMIN_KEY}&id=${s.id}`)
    ).json();
    ok(
      detail.operations.length === 3 && detail.teaRecords.length === 1,
      "详情含完整流水与茶水记录",
    );
  }
  const adminPage = await fetch(`${HTTP_BASE}/admin`);
  ok(adminPage.status === 200, "/admin 状态页可访问");

  send(creator, "resetRoom", { roomId });
  // 广播会同时到达两个连接，先注册 p2 的监听再等待 creator 的回包
  const p2ResetP = waitMsg(p2, "roomReset");
  await waitMsg(creator, "roomReset");
  await p2ResetP;
  ok(true, "房主清零生效");

  // 3. API：server-info 保留，rooms 移除
  const infoRes = await fetch(`${HTTP_BASE}/api/server-info`);
  ok(infoRes.status === 200, "/api/server-info 可用");
  const roomsRes = await fetch(`${HTTP_BASE}/api/rooms`);
  ok(roomsRes.status === 404, "/api/rooms 已移除（404）");

  // 4. 房主移出成员：定向 kicked + playerLeft 带 kicked 标记；被移出者解绑后不再收到房间广播
  send(creator, "kickMember", { roomId, playerId: p2Id });
  const kickedMsg = await waitMsg(p2, "kicked");
  ok(kickedMsg && kickedMsg.roomId === roomId, "被移出成员收到定向 kicked 通知");
  const leftBcast = await waitMsg(creator, "playerLeft");
  ok(
    leftBcast.kicked === true && leftBcast.player.name === "小明",
    "playerLeft 广播带 kicked 标记",
  );

  // 5. 解散房间：数据文件同步删除（p2 已被解绑，只等房主的回包）
  send(creator, "dissolveRoom", { roomId });
  await waitMsg(creator, "roomDissolved");
  await new Promise((r) => setTimeout(r, 300));
  const adminListAfter = await (
    await fetch(`${HTTP_BASE}/api/admin/rooms?key=${ADMIN_KEY}`)
  ).json();
  ok(
    Array.isArray(adminListAfter) && adminListAfter.length === 0,
    "解散后管理列表为空",
  );
  ok(!fs.existsSync(path.join(DATA_DIR, files[0])), "解散后数据文件已删除");

  // 6. 最后一个成员退出：房间应立即删除（不空等 10 分钟 GC）
  send(creator, "createRoom", {
    name: "临时房",
    playerName: "房主",
    playerCount: 2,
    initialFund: 0,
  });
  const tempCreated = await waitMsg(creator, "roomCreated");
  ok(Boolean(tempCreated.room.inviteCode), "可再次创建房间（旧连接已解绑）");
  send(creator, "leaveRoom", {});
  await new Promise((r) => setTimeout(r, 400));
  const adminAfterLeave = await (
    await fetch(`${HTTP_BASE}/api/admin/rooms?key=${ADMIN_KEY}`)
  ).json();
  ok(
    Array.isArray(adminAfterLeave) && adminAfterLeave.length === 0,
    "最后一个成员退出后房间立即删除",
  );
  ok(
    !fs.existsSync(path.join(DATA_DIR, `${tempCreated.room.id}.json`)),
    "临时房数据文件未残留",
  );

  await close(creator);
  await close(p2);

  console.log(failures === 0 ? "== phase2 全部通过 ==" : `== phase2 失败 ${failures} 项 ==`);
  process.exit(failures === 0 ? 0 : 1);
}

(phase === "phase2" ? phase2 : phase1)().catch((err) => {
  console.error("冒烟测试异常:", err);
  process.exit(1);
});
