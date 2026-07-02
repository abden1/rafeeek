import { io, Socket } from "socket.io-client";
import Constants from "expo-constants";

const SOCKET_URL: string = (Constants.expoConfig?.extra as any)?.socketUrl || "http://10.0.2.2:4000";

let socket: Socket | null = null;

export function connectSocket(token: string): Socket {
  if (socket) socket.disconnect();
  socket = io(SOCKET_URL, { auth: { token }, transports: ["websocket"], reconnection: true });
  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}