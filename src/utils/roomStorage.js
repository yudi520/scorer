const RECENT_ROOMS_KEY = 'recentRooms';
const CURRENT_ROOM_KEY = 'currentRoom';
const CURRENT_PLAYER_NAME_KEY = 'currentPlayerName';
const PLAYER_IDENTITY_KEY = 'playerIdentity';

function getRecentRooms() {
  return uni.getStorageSync(RECENT_ROOMS_KEY) || [];
}

function setRecentRooms(rooms) {
  uni.setStorageSync(RECENT_ROOMS_KEY, rooms);
  return rooms;
}

function saveRecentRoom(room) {
  const recentRooms = getRecentRooms()
    .filter((item) => item.inviteCode !== room.inviteCode);

  recentRooms.unshift(room);
  return setRecentRooms(recentRooms.slice(0, 5));
}

function removeRecentRoom(inviteCode) {
  const recentRooms = getRecentRooms()
    .filter((item) => item.inviteCode !== inviteCode);

  return setRecentRooms(recentRooms);
}

function updateStoredRoom(room) {
  uni.setStorageSync(CURRENT_ROOM_KEY, room);
  const recentRooms = getRecentRooms().map((item) => (
    item.inviteCode === room.inviteCode ? room : item
  ));
  setRecentRooms(recentRooms);
}

function clearCurrentRoom() {
  uni.removeStorageSync(CURRENT_ROOM_KEY);
  uni.removeStorageSync(CURRENT_PLAYER_NAME_KEY);
}

/**
 * 玩家身份（房间邀请码 → { playerId, name, token }）
 * - 加入/重连时携带 playerId + token，服务器据此识别"我是我"，防止昵称冒名
 * - token 由服务器在创建/加入时签发，仅保存在本机
 */
function savePlayerIdentity(inviteCode, playerId, name, token) {
  if (!inviteCode || !playerId) return;
  const map = uni.getStorageSync(PLAYER_IDENTITY_KEY) || {};
  const prev = map[inviteCode] || {};
  map[inviteCode] = {
    playerId,
    name: name || prev.name || '',
    token: token || prev.token || '',
  };
  uni.setStorageSync(PLAYER_IDENTITY_KEY, map);
}

function getPlayerIdentity(inviteCode) {
  if (!inviteCode) return null;
  const map = uni.getStorageSync(PLAYER_IDENTITY_KEY) || {};
  const identity = map[inviteCode] || null;
  if (identity && !identity.token && identity.playerId) {
    // 兼容旧版本身份记录（无 token）：仅保留 playerId/name
    return identity;
  }
  return identity;
}

function removePlayerIdentity(inviteCode) {
  if (!inviteCode) return;
  const map = uni.getStorageSync(PLAYER_IDENTITY_KEY) || {};
  delete map[inviteCode];
  uni.setStorageSync(PLAYER_IDENTITY_KEY, map);
}

export {
  RECENT_ROOMS_KEY,
  CURRENT_ROOM_KEY,
  CURRENT_PLAYER_NAME_KEY,
  PLAYER_IDENTITY_KEY,
  getRecentRooms,
  saveRecentRoom,
  removeRecentRoom,
  updateStoredRoom,
  clearCurrentRoom,
  savePlayerIdentity,
  getPlayerIdentity,
  removePlayerIdentity,
};
