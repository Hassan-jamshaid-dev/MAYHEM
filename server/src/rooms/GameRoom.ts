/**
 * GameRoom — active match room.
 * In this scaffold, lobby + match live in LobbyRoom for simpler room-code flow.
 * GameRoom remains available for direct join during active play / future split.
 */
export { LobbyRoom as GameRoom } from './LobbyRoom';
