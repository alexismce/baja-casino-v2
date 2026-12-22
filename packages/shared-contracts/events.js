export const EVENTS = Object.freeze({
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  ROOM_SNAPSHOT: 'room:snapshot',
  PRESENCE_SYNC: 'presence:sync',
  PLAYER_UPDATE: 'player:update',
  CHAT_SEND: 'chat:send',
  CHAT_MESSAGE: 'chat:message',
  DM_SEND: 'dm:send',
  DM_MESSAGE: 'dm:message',
  DM_BLOCKED: 'dm:blocked',
  GAME_ACTION: 'dock:action',
  GAME_STATE: 'engine:state',
  WALLET_SYNC: 'wallet:sync'
});

export function canSendPrivateMessage(sender, recipient) {
  if (!sender || !recipient || sender.id === recipient.id) return false;
  if (sender.activeRoundId && recipient.activeRoundId && sender.activeRoundId === recipient.activeRoundId) {
    return false;
  }
  return true;
}
