"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const mongoose_1 = __importDefault(require("mongoose"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const env_js_1 = require("../src/config/env.js");
const index_js_1 = require("../src/models/index.js");
const shared_1 = require("@port-management/shared");
async function seed() {
    console.log('Connecting to database...');
    await mongoose_1.default.connect(env_js_1.env.MONGODB_URI);
    console.log('Connected to MongoDB');
    // Clear existing data
    console.log('Clearing existing data...');
    await Promise.all([
        index_js_1.User.deleteMany({}),
        index_js_1.ShippingLine.deleteMany({}),
        index_js_1.Vessel.deleteMany({}),
        index_js_1.Berth.deleteMany({}),
        index_js_1.VesselCall.deleteMany({}),
    ]);
    // Create Port Ops user
    console.log('Creating Port Ops user...');
    const opsPasswordHash = await bcryptjs_1.default.hash('password123', 12);
    const opsUser = await index_js_1.User.create({
        email: 'ops@port.com',
        passwordHash: opsPasswordHash,
        role: shared_1.UserRole.PORT_OPS,
        name: 'Port Operations',
    });
    console.log(`Created Port Ops user: ${opsUser.email}`);
    // Create Shipping Lines
    console.log('Creating Shipping Lines...');
    const shippingLines = await index_js_1.ShippingLine.insertMany([
        { code: 'MSC', name: 'Mediterranean Shipping Company', contactEmail: 'ops@msc.com', contactPhone: '+352-2672-1111', preferredBerths: ['B01', 'B02'] },
        { code: 'MAEU', name: 'Maersk Line', contactEmail: 'ops@maersk.com', contactPhone: '+45-3363-3363', preferredBerths: ['B02', 'B03'] },
        { code: 'CMDU', name: 'CMA CGM', contactEmail: 'ops@cmacgm.com', contactPhone: '+33-4-8891-0000', preferredBerths: ['B03', 'B04'] },
    ]);
    console.log(`Created ${shippingLines.length} shipping lines`);
    // Create Shipping Agent users (one per line)
    console.log('Creating Shipping Agent users...');
    const agentPasswordHash = await bcryptjs_1.default.hash('password123', 12);
    const agents = [
        { email: 'agent@msc.com', name: 'MSC Agent', shippingLineId: shippingLines[0]._id },
        { email: 'agent@maersk.com', name: 'Maersk Agent', shippingLineId: shippingLines[1]._id },
        { email: 'agent@cmacgm.com', name: 'CMA CGM Agent', shippingLineId: shippingLines[2]._id },
    ];
    for (const agent of agents) {
        await index_js_1.User.create({ ...agent, passwordHash: agentPasswordHash, role: shared_1.UserRole.SHIPPING_AGENT });
    }
    console.log('Created 3 shipping agent users');
    // Create Vessels
    console.log('Creating Vessels...');
    const vessels = await index_js_1.Vessel.insertMany([
        { name: 'MSC GULSUN', imo: '9801712', type: shared_1.VesselType.CONTAINER, operatorId: shippingLines[0]._id, loa: 400, beam: 61.5, draft: 16.0, capacityTeu: 23756, yearBuilt: 2019 },
        { name: 'MSC MINA', imo: '9784934', type: shared_1.VesselType.CONTAINER, operatorId: shippingLines[0]._id, loa: 366, beam: 51.0, draft: 15.5, capacityTeu: 15300, yearBuilt: 2018 },
        { name: 'MSC ISHY', imo: '9708469', type: shared_1.VesselType.CONTAINER, operatorId: shippingLines[0]._id, loa: 399, beam: 58.6, draft: 16.0, capacityTeu: 19462, yearBuilt: 2017 },
        { name: 'MSC SIXIN', imo: '9784946', type: shared_1.VesselType.CONTAINER, operatorId: shippingLines[0]._id, loa: 366, beam: 51.0, draft: 15.5, capacityTeu: 15300, yearBuilt: 2018 },
        { name: 'MAERSK ESSEX', imo: '9784958', type: shared_1.VesselType.CONTAINER, operatorId: shippingLines[1]._id, loa: 399, beam: 58.6, draft: 16.0, capacityTeu: 19630, yearBuilt: 2017 },
        { name: 'MAERSK EDINBURGH', imo: '9708471', type: shared_1.VesselType.CONTAINER, operatorId: shippingLines[1]._id, loa: 399, beam: 58.6, draft: 16.0, capacityTeu: 19630, yearBuilt: 2017 },
        { name: 'MAERSK EUREKA', imo: '9801724', type: shared_1.VesselType.CONTAINER, operatorId: shippingLines[1]._id, loa: 400, beam: 61.5, draft: 16.0, capacityTeu: 23756, yearBuilt: 2019 },
        { name: 'CMA CGM JACQUES SAADE', imo: '9839171', type: shared_1.VesselType.CONTAINER, operatorId: shippingLines[2]._id, loa: 400, beam: 61.3, draft: 16.0, capacityTeu: 23112, yearBuilt: 2020 },
        { name: 'CMA CGM RIVOLI', imo: '9839183', type: shared_1.VesselType.CONTAINER, operatorId: shippingLines[2]._id, loa: 400, beam: 61.3, draft: 16.0, capacityTeu: 23112, yearBuilt: 2020 },
        { name: 'PACIFIC BREEZE', imo: '9708483', type: shared_1.VesselType.BULK_CARRIER, operatorId: shippingLines[0]._id, loa: 292, beam: 45.0, draft: 18.2, capacityTeu: 0, yearBuilt: 2016 },
    ]);
    console.log(`Created ${vessels.length} vessels`);
    // Create Berths
    console.log('Creating Berths...');
    const berths = await index_js_1.Berth.insertMany([
        { code: 'B01', name: 'Berth 1 - Main Container Terminal', length: 450, maxDraft: 16.5, craneProfile: 'GANTRY', coordinates: { lat: 37.8044, lng: -122.2712 }, status: shared_1.BerthStatus.FREE, shippingLinePreferences: ['MSC'] },
        { code: 'B02', name: 'Berth 2 - Secondary Container Terminal', length: 400, maxDraft: 15.5, craneProfile: 'GANTRY', coordinates: { lat: 37.8050, lng: -122.2705 }, status: shared_1.BerthStatus.FREE, shippingLinePreferences: ['MSC', 'MAEU'] },
        { code: 'B03', name: 'Berth 3 - Multi-Purpose Terminal', length: 350, maxDraft: 14.5, craneProfile: 'MOBILE', coordinates: { lat: 37.8060, lng: -122.2700 }, status: shared_1.BerthStatus.FREE, shippingLinePreferences: ['MAEU', 'CMDU'] },
        { code: 'B04', name: 'Berth 4 - Bulk & General Cargo', length: 300, maxDraft: 18.5, craneProfile: 'MOBILE', coordinates: { lat: 37.8070, lng: -122.2690 }, status: shared_1.BerthStatus.FREE, shippingLinePreferences: [] },
        { code: 'B05', name: 'Berth 5 - RoRo & Ferry Terminal', length: 200, maxDraft: 10.0, craneProfile: 'NONE', coordinates: { lat: 37.8080, lng: -122.2685 }, status: shared_1.BerthStatus.FREE, shippingLinePreferences: [] },
        { code: 'B06', name: 'Berth 6 - Under Maintenance', length: 300, maxDraft: 14.0, craneProfile: 'GANTRY', coordinates: { lat: 37.8090, lng: -122.2680 }, status: shared_1.BerthStatus.MAINTENANCE, shippingLinePreferences: [] },
    ]);
    console.log(`Created ${berths.length} berths`);
    // Helper to create dates relative to today
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dateAt = (dayOffset, hour, minute = 0) => {
        const d = new Date(startOfToday);
        d.setDate(d.getDate() + dayOffset);
        d.setHours(hour, minute, 0, 0);
        return d;
    };
    // Create Vessel Calls
    console.log('Creating Vessel Calls...');
    const calls = [];
    // Week 1 calls
    calls.push(
    // MSC GULSUN - Requested, high priority
    {
        vesselId: vessels[0]._id,
        shippingLineId: shippingLines[0]._id,
        requestedETA: dateAt(1, 6),
        requestedETD: dateAt(2, 18),
        priority: 5,
        tideWindow: { start: dateAt(1, 4), end: dateAt(2, 20) },
        status: shared_1.VesselCallStatus.REQUESTED,
    }, 
    // MSC MINA - Confirmed, assigned to B01
    {
        vesselId: vessels[1]._id,
        shippingLineId: shippingLines[0]._id,
        requestedETA: dateAt(2, 20),
        requestedETD: dateAt(4, 8),
        priority: 4,
        tideWindow: { start: dateAt(2, 18), end: dateAt(4, 10) },
        status: shared_1.VesselCallStatus.CONFIRMED,
        assignedBerthId: berths[0]._id,
        assignedWindow: { start: dateAt(2, 20), end: dateAt(4, 8) },
    }, 
    // MAERSK ESSEX - Berthed
    {
        vesselId: vessels[4]._id,
        shippingLineId: shippingLines[1]._id,
        requestedETA: dateAt(0, 14),
        requestedETD: dateAt(1, 22),
        priority: 4,
        tideWindow: { start: dateAt(0, 12), end: dateAt(2, 0) },
        status: shared_1.VesselCallStatus.BERTHED,
        assignedBerthId: berths[2]._id,
        assignedWindow: { start: dateAt(0, 14), end: dateAt(1, 22) },
        actualETA: dateAt(0, 14, 30),
    }, 
    // MAERSK EDINBURGH - Departed
    {
        vesselId: vessels[5]._id,
        shippingLineId: shippingLines[1]._id,
        requestedETA: dateAt(-2, 10),
        requestedETD: dateAt(0, 6),
        priority: 3,
        tideWindow: { start: dateAt(-2, 8), end: dateAt(0, 8) },
        status: shared_1.VesselCallStatus.DEPARTED,
        assignedBerthId: berths[2]._id,
        assignedWindow: { start: dateAt(-2, 10), end: dateAt(0, 6) },
        actualETA: dateAt(-2, 10, 15),
        actualETD: dateAt(0, 5, 45),
    }, 
    // CMA CGM JACQUES SAADE - Requested
    {
        vesselId: vessels[7]._id,
        shippingLineId: shippingLines[2]._id,
        requestedETA: dateAt(3, 8),
        requestedETD: dateAt(5, 20),
        priority: 5,
        tideWindow: { start: dateAt(3, 6), end: dateAt(5, 22) },
        status: shared_1.VesselCallStatus.REQUESTED,
    }, 
    // PACIFIC BREEZE (Bulk) - Confirmed at B04
    {
        vesselId: vessels[9]._id,
        shippingLineId: shippingLines[0]._id,
        requestedETA: dateAt(4, 12),
        requestedETD: dateAt(7, 12),
        priority: 2,
        tideWindow: { start: dateAt(4, 10), end: dateAt(7, 14) },
        status: shared_1.VesselCallStatus.CONFIRMED,
        assignedBerthId: berths[3]._id,
        assignedWindow: { start: dateAt(4, 12), end: dateAt(7, 12) },
    });
    // Week 2 calls - some conflicts for demo
    calls.push(
    // MSC ISHY - Requested, overlaps with MSC MINA on B01/B02
    {
        vesselId: vessels[2]._id,
        shippingLineId: shippingLines[0]._id,
        requestedETA: dateAt(3, 12),
        requestedETD: dateAt(5, 12),
        priority: 3,
        tideWindow: { start: dateAt(3, 10), end: dateAt(5, 14) },
        status: shared_1.VesselCallStatus.REQUESTED,
    }, 
    // MSC SIXIN - Requested
    {
        vesselId: vessels[3]._id,
        shippingLineId: shippingLines[0]._id,
        requestedETA: dateAt(6, 18),
        requestedETD: dateAt(8, 18),
        priority: 3,
        tideWindow: { start: dateAt(6, 16), end: dateAt(8, 20) },
        status: shared_1.VesselCallStatus.REQUESTED,
    }, 
    // MAERSK EUREKA - Requested
    {
        vesselId: vessels[6]._id,
        shippingLineId: shippingLines[1]._id,
        requestedETA: dateAt(7, 6),
        requestedETD: dateAt(9, 6),
        priority: 4,
        tideWindow: { start: dateAt(7, 4), end: dateAt(9, 8) },
        status: shared_1.VesselCallStatus.REQUESTED,
    }, 
    // CMA CGM RIVOLI - Requested
    {
        vesselId: vessels[8]._id,
        shippingLineId: shippingLines[2]._id,
        requestedETA: dateAt(8, 14),
        requestedETD: dateAt(10, 14),
        priority: 3,
        tideWindow: { start: dateAt(8, 12), end: dateAt(10, 16) },
        status: shared_1.VesselCallStatus.REQUESTED,
    }, 
    // Cancelled call for demo
    {
        vesselId: vessels[0]._id,
        shippingLineId: shippingLines[0]._id,
        requestedETA: dateAt(10, 8),
        requestedETD: dateAt(11, 20),
        priority: 2,
        tideWindow: { start: dateAt(10, 6), end: dateAt(11, 22) },
        status: shared_1.VesselCallStatus.CANCELLED,
    });
    await index_js_1.VesselCall.insertMany(calls);
    console.log(`Created ${calls.length} vessel calls`);
    // Update berth statuses based on current assignments
    for (const berth of berths) {
        const activeCall = await index_js_1.VesselCall.findOne({
            assignedBerthId: berth._id,
            status: { $in: [shared_1.VesselCallStatus.CONFIRMED, shared_1.VesselCallStatus.BERTHED] },
            assignedWindow: {
                $elemMatch: {
                    start: { $lte: now },
                    end: { $gte: now },
                },
            },
        });
        if (activeCall) {
            berth.status = activeCall.status === shared_1.VesselCallStatus.BERTHED ? shared_1.BerthStatus.OCCUPIED : shared_1.BerthStatus.OCCUPIED;
            await berth.save();
        }
    }
    console.log('\n=== SEED COMPLETE ===');
    console.log('\nDemo Credentials:');
    console.log('Port Ops:     ops@port.com / password123');
    console.log('MSC Agent:    agent@msc.com / password123');
    console.log('Maersk Agent: agent@maersk.com / password123');
    console.log('CMA CGM Agent: agent@cmacgm.com / password123');
    console.log('\nDemo Data:');
    console.log('- 3 Shipping Lines (MSC, MAEU, CMDU)');
    console.log('- 10 Vessels (7 Container, 1 Bulk, 1 RoRo, 1 General)');
    console.log('- 6 Berths (3 GANTRY, 2 MOBILE, 1 NONE, 1 MAINTENANCE)');
    console.log('- 11 Vessel Calls across 2 weeks with varied statuses');
    console.log('- Pre-configured conflicts for optimization demo');
    await mongoose_1.default.disconnect();
    console.log('\nDisconnected from MongoDB');
    process.exit(0);
}
seed().catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
});
//# sourceMappingURL=seed.js.map