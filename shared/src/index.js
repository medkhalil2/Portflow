"use strict";
/**
 * Shared TypeScript interfaces for Port Management System
 * Used by both backend (Node/Express) and frontend (Angular)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.VesselTypeValues = exports.VesselType = exports.BerthStatusValues = exports.BerthStatus = exports.VesselCallStatusValues = exports.VesselCallStatus = exports.UserRoleValues = exports.UserRole = void 0;
exports.UserRole = {
    PORT_OPS: 'PORT_OPS',
    SHIPPING_AGENT: 'SHIPPING_AGENT',
};
exports.UserRoleValues = ['PORT_OPS', 'SHIPPING_AGENT'];
exports.VesselCallStatus = {
    REQUESTED: 'REQUESTED',
    CONFIRMED: 'CONFIRMED',
    BERTHED: 'BERTHED',
    DEPARTED: 'DEPARTED',
    CANCELLED: 'CANCELLED',
};
exports.VesselCallStatusValues = ['REQUESTED', 'CONFIRMED', 'BERTHED', 'DEPARTED', 'CANCELLED'];
exports.BerthStatus = {
    FREE: 'FREE',
    OCCUPIED: 'OCCUPIED',
    MAINTENANCE: 'MAINTENANCE',
};
exports.BerthStatusValues = ['FREE', 'OCCUPIED', 'MAINTENANCE'];
exports.VesselType = {
    CONTAINER: 'CONTAINER',
    BULK_CARRIER: 'BULK_CARRIER',
    TANKER: 'TANKER',
    RO_RO: 'RO_RO',
    GENERAL_CARGO: 'GENERAL_CARGO',
    CRUISE: 'CRUISE',
    OTHER: 'OTHER',
};
exports.VesselTypeValues = ['CONTAINER', 'BULK_CARRIER', 'TANKER', 'RO_RO', 'GENERAL_CARGO', 'CRUISE', 'OTHER'];
//# sourceMappingURL=index.js.map