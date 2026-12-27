import { Injectable, signal, computed, effect } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { BerthStatusEvent, CallUpdatedEvent, ConflictAlertEvent, BerthStatus, VesselCallStatus } from '@port-management/shared';

@Injectable({ providedIn: 'root' })
export class WebSocketService {
  private socket: Socket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 1000;

  // Signals for reactive state
  isConnected = signal(false);
  berthStatusMap = signal<Map<string, BerthStatus>>(new Map());
  callUpdates = signal<CallUpdatedEvent | null>(null);
  alerts = signal<ConflictAlertEvent | null>(null);

  // Read-only accessors
  berthStatus$ = computed(() => this.berthStatusMap());
  callUpdates$ = computed(() => this.callUpdates());
  alerts$ = computed(() => this.alerts());

  constructor(private authService: AuthService) {
    // Auto-connect when auth state changes. `connect()`/`disconnect()` both
    // write to signals (isConnected, berthStatusMap, ...), which requires
    // `allowSignalWrites` — otherwise Angular throws NG0600 on login/logout.
    effect(() => {
      const user = this.authService.currentUser();
      const token = this.authService.accessToken();

      if (user && token) {
        this.connect();
      } else {
        this.disconnect();
      }
    }, { allowSignalWrites: true });
  }

  private connect(): void {
    // A socket that is connected or still reconnecting is reused: creating a second
    // one on a token refresh leaked the old socket and doubled every event. One
    // that gave up reconnecting is not active, so it is replaced.
    if (this.socket?.active) return;
    this.socket?.disconnect();

    if (!this.authService.accessToken()) return;

    this.socket = io(environment.wsUrl, {
      // Evaluated on every (re)connect, so a reconnect after the 15-minute access
      // token expired and was refreshed sends the new token instead of the stale
      // one captured at first connect.
      auth: (cb) => cb({ token: this.authService.accessToken() }),
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: this.maxReconnectAttempts,
      reconnectionDelay: this.reconnectDelay,
      reconnectionDelayMax: 10000,
      timeout: 20000,
    });

    this.socket.on('connect', () => {
      console.log('WebSocket connected:', this.socket?.id);
      this.isConnected.set(true);
      this.reconnectAttempts = 0;

      // Join rooms based on user role
      const rooms = ['berths'];
      const user = this.authService.currentUser();
      if (user?.role === 'PORT_OPS') {
        rooms.push('ops');
      }
      if (user?.shippingLineId) {
        rooms.push(`shipping-line:${user.shippingLineId}`);
      }
      this.socket?.emit('join:rooms', rooms);
    });

    this.socket.on('disconnect', (reason) => {
      console.log('WebSocket disconnected:', reason);
      this.isConnected.set(false);
    });

    this.socket.on('connect_error', (error) => {
      console.error('WebSocket connection error:', error);
      this.reconnectAttempts++;
      if (this.reconnectAttempts >= this.maxReconnectAttempts) {
        console.error('Max reconnection attempts reached');
      }
    });

    // Event listeners
    this.socket.on('berth:status', (event: BerthStatusEvent) => {
      this.berthStatusMap.update((map) => {
        const newMap = new Map(map);
        newMap.set(event.berthId, event.status);
        return newMap;
      });
    });

    this.socket.on('call:updated', (event: CallUpdatedEvent) => {
      this.callUpdates.set(event);
    });

    this.socket.on('alert:conflict', (event: ConflictAlertEvent) => {
      this.alerts.set(event);
    });
  }

  private disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.isConnected.set(false);
      this.berthStatusMap.set(new Map());
      this.callUpdates.set(null);
      this.alerts.set(null);
    }
  }

  // Public methods
  getBerthStatus(berthId: string): BerthStatus | undefined {
    return this.berthStatusMap().get(berthId);
  }

  forceReconnect(): void {
    this.disconnect();
    this.reconnectAttempts = 0;
    this.connect();
  }

  joinRooms(rooms: string[]): void {
    this.socket?.emit('join:rooms', rooms);
  }

  leaveRooms(rooms: string[]): void {
    this.socket?.emit('leave:rooms', rooms);
  }
}