/**
 * Shared TypeScript interfaces for Port Management System
 * Used by both backend (Node/Express) and frontend (Angular)
 */
export type UserRole = 'PORT_OPS' | 'SHIPPING_AGENT';
export declare const UserRole: {
    readonly PORT_OPS: "PORT_OPS";
    readonly SHIPPING_AGENT: "SHIPPING_AGENT";
};
export declare const UserRoleValues: readonly ["PORT_OPS", "SHIPPING_AGENT"];
export type VesselCallStatus = 'REQUESTED' | 'CONFIRMED' | 'BERTHED' | 'DEPARTED' | 'CANCELLED';
export declare const VesselCallStatus: {
    readonly REQUESTED: "REQUESTED";
    readonly CONFIRMED: "CONFIRMED";
    readonly BERTHED: "BERTHED";
    readonly DEPARTED: "DEPARTED";
    readonly CANCELLED: "CANCELLED";
};
export declare const VesselCallStatusValues: readonly ["REQUESTED", "CONFIRMED", "BERTHED", "DEPARTED", "CANCELLED"];
export type BerthStatus = 'FREE' | 'OCCUPIED' | 'MAINTENANCE';
export declare const BerthStatus: {
    readonly FREE: "FREE";
    readonly OCCUPIED: "OCCUPIED";
    readonly MAINTENANCE: "MAINTENANCE";
};
export declare const BerthStatusValues: readonly ["FREE", "OCCUPIED", "MAINTENANCE"];
export type VesselType = 'CONTAINER' | 'BULK_CARRIER' | 'TANKER' | 'RO_RO' | 'GENERAL_CARGO' | 'CRUISE' | 'OTHER';
export declare const VesselType: {
    readonly CONTAINER: "CONTAINER";
    readonly BULK_CARRIER: "BULK_CARRIER";
    readonly TANKER: "TANKER";
    readonly RO_RO: "RO_RO";
    readonly GENERAL_CARGO: "GENERAL_CARGO";
    readonly CRUISE: "CRUISE";
    readonly OTHER: "OTHER";
};
export declare const VesselTypeValues: readonly ["CONTAINER", "BULK_CARRIER", "TANKER", "RO_RO", "GENERAL_CARGO", "CRUISE", "OTHER"];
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
    shippingLineId?: string;
    createdAt: Date | string;
    updatedAt: Date | string;
}
export interface ShippingLine {
    id: string;
    name: string;
    code: string;
    contactEmail: string;
    preferredBerthIds: string[];
    createdAt: Date | string;
    updatedAt: Date | string;
}
export interface Vessel {
    id: string;
    imo: string;
    name: string;
    loa: number;
    beam: number;
    draft: number;
    type: VesselType;
    operatorId: string;
    operator?: ShippingLine;
    createdAt: Date | string;
    updatedAt: Date | string;
}
export interface Berth {
    id: string;
    code: string;
    name: string;
    length: number;
    maxDraft: number;
    craneProfile: 'GANTRY' | 'MOBILE' | 'NONE';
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
    priority: number;
    tideWindow: TideWindow;
    conflicts?: VesselCallConflict[];
    createdAt: Date | string;
    updatedAt: Date | string;
}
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
export interface AuthRegisterRequest {
    email: string;
    password: string;
    role: UserRole;
    shippingLineName?: string;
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
    dateFrom?: string;
    dateTo?: string;
    sortBy?: 'requestedETA' | 'priority' | 'createdAt';
    sortOrder?: 'asc' | 'desc';
}
export interface BerthAssignmentRequest {
    berthId: string;
    windowStart: string;
    windowEnd: string;
}
export interface BerthAllocationSuggestion {
    feasible: boolean;
    assignedBerthId?: string;
    assignedWindow?: TimeWindow;
    conflicts?: VesselCallWithDetails[];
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
export interface UtilizationReport {
    berthId: string;
    berthCode: string;
    date: string;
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
//# sourceMappingURL=index.d.ts.map