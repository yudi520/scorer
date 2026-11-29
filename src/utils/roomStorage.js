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
 * 玩家身份（房间邀请码 → { playerId, name }）
 * 加入/重连时：昵称与身份记录一致才携带 playerId，
 * 服务器据此识别"我是我"，防止昵称冒名
 */
function savePlayerIdentity(inviteCode, playerId, name) {
  if (!inviteCode || !playerId) return;
  const map = uni.getStorageSync(PLAYER_IDENTITY_KEY) || {};
  map[inviteCode] = { playerId, name: name || "" };
  uni.setStorageSync(PLAYER_IDENTITY_KEY, map);
}

function getPlayerIdentity(inviteCode) {
  if (!inviteCode) return null;
  const map = uni.getStorageSync(PLAYER_IDENTITY_KEY) || {};
  return map[inviteCode] || null;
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
