export class PresenceService {
  constructor() {
    this.connections = new Map(); // userId -> Set<socketId>
  }

  addConnection(userId, socketId) {
    const existing = this.connections.get(userId) ?? new Set();
    existing.add(socketId);
    this.connections.set(userId, existing);
    return existing.size;
  }

  removeConnection(userId, socketId) {
    const existing = this.connections.get(userId);
    if (!existing) {
      return 0;
    }
    existing.delete(socketId);
    if (existing.size === 0) {
      this.connections.delete(userId);
      return 0;
    }
    return existing.size;
  }

  isOnline(userId) {
    return this.connections.has(userId);
  }

  getOnlineUserIds() {
    return Array.from(this.connections.keys());
  }
}
