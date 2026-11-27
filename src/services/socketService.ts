// [LEGACY API / SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
// import { io, Socket } from 'socket.io-client';
//
// const baseApiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
// // Use string replacement instead of URL object to avoid 'ws://https/' malformed URLs
// const SOCKET_URL = baseApiUrl.replace(/\/api$/, '').replace(/\/api\/$/, '');

class SocketService {
  // private socket: Socket | null = null;

  initialize() {
    // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
    return null;
  }

  joinUserRoom(_userId: string) {
    // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
  }

  joinGroupRoom(_groupId: string) {
    // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
  }

  joinNoteRoom(_noteId: string) {
    // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
  }

  on(_event: string, _callback: (data: any) => void) {
    // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
  }

  off(_event: string, _callback?: (data: any) => void) {
    // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
  }

  disconnect() {
    // [LEGACY SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
  }
}

export const socketService = new SocketService();
