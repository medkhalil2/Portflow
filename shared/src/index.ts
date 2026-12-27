/**
 * Shared TypeScript interfaces for Port Management System
 * Used by both backend (Node/Express) and frontend (Angular)
 */

export type UserRole = 'PORT_OPS' | 'SHIPPING_AGENT';
export const UserRole = {
  PORT_OPS: 'PORT_OPS' as const,
  SHIPPING_AGENT: 'SHIPPING_AGENT' as const,
} as const;
export const UserRoleValues = ['PORT_OPS', 'SHIPPING_AGENT'] as const;

export type VesselCallStatus =
  | 'REQUESTED'
  | 'CONFIRMED'
  | 'BERTHED'
  | 'DEPARTED'
  | 'CANCELLED';
export const VesselCallStatus = {
  REQUESTED: 'REQUESTED' as const,
  CONFIRMED: 'CONFIRMED' as const,
  BERTHED: 'BERTHED' as const,
  DEPARTED: 'DEPARTED' as const,
  CANCELLED: 'CANCELLED' as const,
} as const;
export const VesselCallStatusValues = ['REQUESTED', 'CONFIRMED', 'BERTHED', 'DEPARTED', 'CANCELLED'] as const;

export type BerthStatus = 'FREE' | 'OCCUPIED' | 'MAINTENANCE';
export const BerthStatus = {
  FREE: 'FREE' as const,
  OCCUPIED: 'OCCUPIED' as const,
  MAINTENANCE: 'MAINTENANCE' as const,
} as const;
export const BerthStatusValues = ['FREE', 'OCCUPIED', 'MAINTENANCE'] as const;

export type VesselType =
  | 'CONTAINER'
  | 'BULK_CARRIER'
  | 'TANKER'
  | 'RO_RO'
  | 'GENERAL_CARGO'
  | 'CRUISE'
  | 'OTHER';
export const VesselType = {
  CONTAINER: 'CONTAINER' as const,
  BULK_CARRIER: 'BULK_CARRIER' as const,
  TANKER: 'TANKER' as const,
  RO_RO: 'RO_RO' as const,
  GENERAL_CARGO: 'GENERAL_CARGO' as const,
  CRUISE: 'CRUISE' as const,
  OTHER: 'OTHER' as const,
} as const;
export const VesselTypeValues = ['CONTAINER', 'BULK_CARRIER', 'TANKER', 'RO_RO', 'GENERAL_CARGO', 'CRUISE', 'OTHER'] as const;

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface TimeWindow {
  start: Date | string;
  end: Date | string;
}

export interface TideWindow {
  earliest: Date | string;
  latest: Date | string;
  start?: Date | string;
  end?: Date | string;
}

export interface User {
  id: string;
  email: string;
  role: UserRole;
  shippingLineId?: string; // Required for SHIPPING_AGENT
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ShippingLine {
  id: string;
  name: string;
  code: string; // Short code, e.g., "MSC", "MAEU", "CMA"
  contactEmail: string;
  preferredBerthIds: string[]; // References to Berth IDs
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface Vessel {
  id: string;
  imo: string; // Unique IMO number (7 digits)
  name: string;
  loa: number; // Length overall in meters
  beam: number; // Beam in meters
  draft: number; // Max draft in meters
  type: VesselType;
  operatorId: string; // Reference to ShippingLine
  operator?: ShippingLine;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface Berth {
  id: string;
  code: string; // Unique code, e.g., "B01", "B02"
  name: string;
  length: number; // Max vessel LOA in meters
  maxDraft: number; // Max vessel draft in meters
  craneProfile: 'GANTRY' | 'MOBILE' | 'NONE'; // Crane capability
  coordinates: Coordinates;
  status: BerthStatus;
  currentCall?: any;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface VesselCallConflict {
  id?: string;
  callId?: string;
  berthId?: string;
  severity?: 'warning' | 'error';
  vessel?: Vessel;
  assignedWindow?: TimeWindow;
  assignedBerth?: Berth;
}

export interface VesselCall {
  id: string;
  vesselId: string;
  shippingLineId: string;
  requestedETA: Date | string;
  requestedETD: Date | string;
  assignedBerthId?: string | null;
  assignedWindow?: TimeWindow | null;
  actualETA?: Date | string | null;
  actualETD?: Date | string | null;
  status: VesselCallStatus;
  priority: number; // 1-5, higher = more urgent
  tideWindow: TideWindow; // Earliest/latest due to tide constraints
  conflicts?: VesselCallConflict[]; // Conflicts with other calls
  createdAt: Date | string;
  updatedAt: Date | string;
}

// Extended types with populated references (for API responses)
export interface VesselCallWithDetails extends VesselCall {
  vessel: Vessel;
  shippingLine: ShippingLine;
  assignedBerth?: Berth | null;
}

export interface VesselWithOperator extends Vessel {
  operator: ShippingLine;
}

export interface BerthWithCurrentCall extends Berth {
  currentCall?: VesselCallWithDetails | null;
}

// API Request/Response types
export interface AuthRegisterRequest {
  email: string;
  password: string;
  role: UserRole;
  shippingLineName?: string; // Required if role === SHIPPING_AGENT
  shippingLineCode?: string;
  shippingLineContactEmail?: string;
}

export interface AuthLoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  // refreshToken is in httpOnly cookie
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface VesselCallListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: VesselCallStatus;
  vesselId?: string;
  berthId?: string;
  shippingLineId?: string;
  dateFrom?: string; // ISO date
  dateTo?: string;
  sortBy?: 'requestedETA' | 'priority' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export interface BerthAssignmentRequest {
  berthId: string;
  windowStart: string; // ISO datetime
  windowEnd: string; // ISO datetime
}

export interface BerthAllocationSuggestion {
  feasible: boolean;
  assignedBerthId?: string;
  assignedWindow?: TimeWindow;
  conflicts?: VesselCallWithDetails[]; // Conflicting calls if not feasible
  reason?: string;
}

export interface BerthOptimizationResult {
  optimized: number;
  failed: number;
  conflicts: Array<{
    callId: string;
    conflictingCallIds: string[];
    reason: string;
  }>;
}

// WebSocket event types
export interface BerthStatusEvent {
  berthId: string;
  status: BerthStatus;
  vesselCallId?: string;
  vesselName?: string;
  timestamp: string;
}

export interface CallUpdatedEvent {
  callId: string;
  status: VesselCallStatus;
  assignedBerthId?: string;
  assignedWindow?: TimeWindow;
  timestamp: string;
}

export interface ConflictAlertEvent {
  callId: string;
  conflictingCallIds: string[];
  message: string;
  timestamp: string;
}

export type ServerToClientEvents = {
  'berth:status': (event: BerthStatusEvent) => void;
  'call:updated': (event: CallUpdatedEvent) => void;
  'alert:conflict': (event: ConflictAlertEvent) => void;
};

export type ClientToServerEvents = {
  'join:rooms': (rooms: string[]) => void;
  'leave:rooms': (rooms: string[]) => void;
};

// Report types
export interface UtilizationReport {
  berthId: string;
  berthCode: string;
  date: string; // YYYY-MM-DD
  occupiedHours: number;
  totalHours: number;
  utilizationPercent: number;
  callsCount: number;
}

export interface TurnaroundReport {
  vesselType: VesselType;
  averageTurnaroundHours: number;
  callsCount: number;
  minTurnaroundHours: number;
  maxTurnaroundHours: number;
}