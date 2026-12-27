import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { UserRole } from '@port-management/shared';
import { ServerToClientEvents, ClientToServerEvents } from '@port-management/shared';

interface AuthenticatedSocket extends Socket<ClientToServerEvents, ServerToClientEvents> {
  user?: {
    userId: string;
    email: string;
    role: UserRole;
    shippingLineId?: string;
  };
}

let ioInstance: Server<ClientToServerEvents, ServerToClientEvents> | null = null;

export function initializeSocketIO(httpServer: HttpServer): Server<ClientToServerEvents, ServerToClientEvents> {
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: env.FRONTEND_URL,
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Authentication middleware
  io.use(async (socket: AuthenticatedSocket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as {
        userId: string;
        email: string;
        role: UserRole;
        shippingLineId?: string;
      };

      socket.user = decoded;
      next();
    } catch (error) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket: AuthenticatedSocket) => {
    console.log(`Socket connected: ${socket.id} (${socket.user?.email}, ${socket.user?.role})`);

    // Join rooms based on user role
    const rooms: string[] = [];

    // All authenticated users join 'berths' for public berth status
    rooms.push('berths');

    if (socket.user?.role === UserRole.PORT_OPS) {
      rooms.push('ops');
    }

    if (socket.user?.shippingLineId) {
      rooms.push(`shipping-line:${socket.user.shippingLineId}`);
    }

    socket.join(rooms);
    console.log(`Socket ${socket.id} joined rooms: ${rooms.join(', ')}`);

    // Handle explicit room joins
    socket.on('join:rooms', (roomNames: string[]) => {
      const allowedRooms = roomNames.filter((room) => {
        if (room === 'berths' || room === 'ops') {
          return socket.user?.role === UserRole.PORT_OPS || room === 'berths';
        }
        if (room.startsWith('shipping-line:')) {
          const shippingLineId = room.split(':')[1];
          return socket.user?.shippingLineId === shippingLineId || socket.user?.role === UserRole.PORT_OPS;
        }
        return false;
      });

      socket.join(allowedRooms);
      console.log(`Socket ${socket.id} joined additional rooms: ${allowedRooms.join(', ')}`);
    });

    socket.on('leave:rooms', (roomNames: string[]) => {
      roomNames.forEach((room) => socket.leave(room));
      console.log(`Socket ${socket.id} left rooms: ${roomNames.join(', ')}`);
    });

    socket.on('disconnect', (reason) => {
      console.log(`Socket disconnected: ${socket.id} (${reason})`);
    });

    socket.on('error', (error) => {
      console.error(`Socket error: ${socket.id}`, error);
    });
  });

  ioInstance = io;
  return io;
}

export function getIO(): Server<ClientToServerEvents, ServerToClientEvents> | null {
  return ioInstance;
}

// Helper functions to emit events
export function emitBerthStatus(event: Parameters<ServerToClientEvents['berth:status']>[0]): void {
  ioInstance?.to('berths').emit('berth:status', event);
}

export function emitCallUpdated(event: Parameters<ServerToClientEvents['call:updated']>[0]): void {
  ioInstance?.to('ops').emit('call:updated', event);
  // Also emit to specific shipping line if we have the info
  // This would need the shippingLineId from the call
}

export function emitCallUpdatedToShippingLine(shippingLineId: string, event: Parameters<ServerToClientEvents['call:updated']>[0]): void {
  ioInstance?.to(`shipping-line:${shippingLineId}`).emit('call:updated', event);
}

export function emitConflictAlert(event: Parameters<ServerToClientEvents['alert:conflict']>[0]): void {
  ioInstance?.to('ops').emit('alert:conflict', event);
}