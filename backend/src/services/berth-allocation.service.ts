import { VesselCall, Berth, ShippingLine } from '../models/index.js';
import { VesselCallStatus, BerthAllocationSuggestion, TimeWindow } from '@port-management/shared';
import { withBerthLock, findBerthConflicts } from './berth-booking.service.js';

const MAX_REPLANS = 3;

export class BerthAllocationService {
  /**
   * Suggest berth allocation for a single vessel call
   * Returns the best available berth and window, or conflicts if not feasible
   */
  static async suggestAllocation(call: any): Promise<BerthAllocationSuggestion> {
    const vessel = call.vesselId;
    const shippingLine = call.shippingLineId;
    const requestedStart = new Date(call.requestedETA);
    const requestedEnd = new Date(call.requestedETD);
    const tideEarliest = new Date(call.tideWindow?.earliest || call.tideWindow?.start);
    const tideLatest = new Date(call.tideWindow?.latest || call.tideWindow?.end);

    // Get all berths that physically fit the vessel. Crane suitability is applied
    // below, where the vessel type is known: only CONTAINER vessels require a
    // GANTRY berth, so filtering on craneProfile here would wrongly exclude
    // berths that are valid for bulk/general cargo.
    const berths = await Berth.find({
      length: { $gte: vessel.loa },
      maxDraft: { $gte: vessel.draft },
      status: { $ne: 'MAINTENANCE' },
    }).lean();

    if (berths.length === 0) {
      return {
        feasible: false,
        reason: 'No compatible berths found for vessel dimensions',
      };
    }

    // Filter by crane profile for container vessels AND double-check dimensions
    const compatibleBerths = berths.filter((b: any) => {
      if (vessel.type === 'CONTAINER' && b.craneProfile !== 'GANTRY') {
        return false;
      }
      // Extra safety check for dimensions
      if (b.length < vessel.loa || b.maxDraft < vessel.draft) {
        return false;
      }
      return true;
    });

    if (compatibleBerths.length === 0) {
      return {
        feasible: false,
        reason: 'No berths with required crane profile (GANTRY for container vessels)',
      };
    }

    // Get existing assignments in the tide window (expanded by 24h buffer)
    const bufferMs = 24 * 60 * 60 * 1000;
    const searchStart = new Date(tideEarliest.getTime() - bufferMs);
    const searchEnd = new Date(tideLatest.getTime() + bufferMs);

    const existingCalls = await VesselCall.find({
      assignedBerthId: { $in: compatibleBerths.map((b: any) => b._id) },
      status: { $in: [VesselCallStatus.CONFIRMED, VesselCallStatus.BERTHED] },
      'assignedWindow.start': { $lt: searchEnd },
      'assignedWindow.end': { $gt: searchStart },
    })
      .populate('vesselId', 'name imo')
      .populate('assignedBerthId', 'code name')
      .lean();

    // Build occupancy map per berth
    const occupancyMap = new Map<string, Array<{ start: Date; end: Date; callId: string }>>();
    for (const existingCall of existingCalls) {
      const berthRef = existingCall.assignedBerthId as any;
      if (!berthRef || !existingCall.assignedWindow?.start || !existingCall.assignedWindow?.end) {
        continue;
      }
      const berthId = (berthRef._id ?? berthRef).toString();
      if (!occupancyMap.has(berthId)) {
        occupancyMap.set(berthId, []);
      }
      occupancyMap.get(berthId)!.push({
        start: new Date(existingCall.assignedWindow.start),
        end: new Date(existingCall.assignedWindow.end),
        callId: existingCall._id.toString(),
      });
    }

    // Calculate call duration
    const durationMs = requestedEnd.getTime() - requestedStart.getTime();

    if (!Number.isFinite(durationMs) || durationMs <= 0) {
      return {
        feasible: false,
        reason: 'Requested ETD must be after requested ETA',
      };
    }

    if (!Number.isFinite(tideEarliest.getTime()) || !Number.isFinite(tideLatest.getTime())) {
      return {
        feasible: false,
        reason: 'Call is missing a valid tide window',
      };
    }

    // Score each berth
    const scoredBerths: Array<{ berth: any; score: number; window: TimeWindow; conflicts: any[] }> = [];

    for (const berth of compatibleBerths) {
      const berthId = (berth as any)._id.toString();
      const occupied = occupancyMap.get(berthId) || [];

      // Find earliest feasible window within tide window
      const window = this.findEarliestWindow(
        tideEarliest,
        tideLatest,
        requestedStart,
        requestedEnd,
        occupied,
        durationMs
      );

      if (!window) {
        continue; // No feasible window on this berth
      }

      // Calculate score (lower is better)
      let score = 0;

      // Prefer requested time (penalty for deviation in hours)
      const deviationMs = Math.abs(new Date(window.start).getTime() - requestedStart.getTime());
      score += deviationMs / (1000 * 60 * 60) * 10;

      // Preferred berth bonus. `shippingLine` may be an unpopulated ObjectId or
      // a dangling reference, so read it optionally.
      const preferredBerthIds = (shippingLine?.preferredBerthIds || []).map((id: any) =>
        (id?._id ?? id).toString()
      );
      if (preferredBerthIds.includes(berthId)) {
        score -= 50;
      }

      // Prefer berths with less utilization (gap after assignment)
      const nextOccupied = occupied
        .filter((o) => o.start > new Date(window.end))
        .sort((a, b) => a.start.getTime() - b.start.getTime())[0];
      if (nextOccupied) {
        const gapHours = (nextOccupied.start.getTime() - new Date(window.end).getTime()) / (1000 * 60 * 60);
        score += Math.max(0, 24 - gapHours) * 2; // Penalty if gap < 24h
      }

      scoredBerths.push({ berth, score, window, conflicts: [] });
    }

    if (scoredBerths.length === 0) {
      // Find conflicts for explanation
      const conflicts = await this.findConflicts(
        compatibleBerths.map((b: any) => (b as any)._id),
        tideEarliest,
        tideLatest
      );
      return {
        feasible: false,
        conflicts,
        reason: 'No feasible window found on any compatible berth',
      };
    }

    // Sort by score and return best
    scoredBerths.sort((a, b) => a.score - b.score);
    const best = scoredBerths[0];

    return {
      feasible: true,
      assignedBerthId: best.berth._id.toString(),
      assignedWindow: best.window,
    };
  }

  /**
   * Find earliest feasible window for a berth given existing occupancy
   */
  private static findEarliestWindow(
    tideEarliest: Date,
    tideLatest: Date,
    requestedStart: Date,
    requestedEnd: Date,
    occupied: Array<{ start: Date; end: Date; callId: string }>,
    durationMs: number
  ): TimeWindow | null {
    // Sort occupied slots by start time
    const sortedOccupied = [...occupied].sort((a, b) => a.start.getTime() - b.start.getTime());

    // Candidate start times to try
    const candidates: Date[] = [];

    // 1. Requested start (if within tide window)
    if (requestedStart >= tideEarliest && requestedEnd <= tideLatest) {
      candidates.push(new Date(requestedStart));
    }

    // 2. Tide earliest
    candidates.push(new Date(tideEarliest));

    // 3. After each occupied slot
    for (const slot of sortedOccupied) {
      const candidate = new Date(slot.end);
      if (candidate >= tideEarliest) {
        candidates.push(candidate);
      }
    }

    // Try each candidate
    for (const candidateStart of candidates) {
      const candidateEnd = new Date(candidateStart.getTime() + durationMs);

      // Check within tide window
      if (candidateEnd > tideLatest) {
        continue;
      }

      // Check for conflicts with occupied slots
      let hasConflict = false;
      for (const slot of sortedOccupied) {
        if (candidateStart < slot.end && candidateEnd > slot.start) {
          hasConflict = true;
          break;
        }
      }

      if (!hasConflict) {
        return { start: candidateStart, end: candidateEnd };
      }
    }

    return null;
  }

  /**
   * Find conflicting calls for a set of berths in a time window
   */
  private static async findConflicts(
    berthIds: any[],
    windowStart: Date,
    windowEnd: Date
  ): Promise<any[]> {
    const conflicts = await VesselCall.find({
      assignedBerthId: { $in: berthIds },
      status: { $in: [VesselCallStatus.CONFIRMED, VesselCallStatus.BERTHED] },
      'assignedWindow.start': { $lt: windowEnd },
      'assignedWindow.end': { $gt: windowStart },
    })
      .populate('vesselId', 'name imo')
      .populate('assignedBerthId', 'code name')
      .lean();

    return conflicts.map((c: any) => ({
      id: c._id.toString(),
      vessel: c.vesselId,
      assignedBerth: c.assignedBerthId,
      assignedWindow: c.assignedWindow,
    }));
  }

  /**
   * Batch optimize all REQUESTED calls while respecting existing CONFIRMED/BERTHED occupancy.
   * Greedy algorithm: sort by priority desc, then requestedETA asc
   */
  static async optimizeAll(): Promise<{
    optimized: number;
    failed: number;
    conflicts: Array<{ callId: string; conflictingCallIds: string[]; reason: string }>;
  }> {
    const [pendingCalls, activeCalls, berths] = await Promise.all([
      VesselCall.find({ status: VesselCallStatus.REQUESTED })
        .populate('vesselId', 'name imo loa beam draft type')
        .populate('shippingLineId', 'name code preferredBerthIds')
        .sort({ priority: -1, requestedETA: 1 })
        .lean(),
      VesselCall.find({
        status: { $in: [VesselCallStatus.CONFIRMED, VesselCallStatus.BERTHED] },
        assignedBerthId: { $ne: null },
      })
        .select('assignedBerthId assignedWindow')
        .lean(),
      Berth.find({
        status: { $ne: 'MAINTENANCE' },
      }).lean(),
    ]);

    // Seed occupancy map with existing CONFIRMED and BERTHED calls
    const occupancyMap = new Map<string, Array<{ start: Date; end: Date; callId: string }>>();
    for (const active of activeCalls) {
      const berthId = active.assignedBerthId?.toString();
      if (!berthId || !active.assignedWindow?.start || !active.assignedWindow?.end) continue;
      if (!occupancyMap.has(berthId)) {
        occupancyMap.set(berthId, []);
      }
      occupancyMap.get(berthId)!.push({
        start: new Date(active.assignedWindow.start),
        end: new Date(active.assignedWindow.end),
        callId: active._id.toString(),
      });
    }

    let optimized = 0;
    let failed = 0;
    const conflicts: Array<{ callId: string; conflictingCallIds: string[]; reason: string }> = [];

    const retries = new Map<string, number>();
    for (let i = 0; i < pendingCalls.length; i++) {
      const call = pendingCalls[i];
      const vessel = call.vesselId as any;
      const shippingLine = call.shippingLineId as any;

      if (!vessel) {
        failed++;
        conflicts.push({
          callId: call._id.toString(),
          conflictingCallIds: [],
          reason: 'Missing vessel details for this call',
        });
        continue;
      }

      const durationMs = new Date(call.requestedETD).getTime() - new Date(call.requestedETA).getTime();
      const tideEarliest = new Date(call.tideWindow?.earliest || call.tideWindow?.start || call.requestedETA);
      const tideLatest = new Date(call.tideWindow?.latest || call.tideWindow?.end || call.requestedETD);

      // A non-positive or unparseable duration would make findEarliestWindow
      // return a zero/negative-length window, silently confirming a bad call.
      if (
        !Number.isFinite(durationMs) ||
        durationMs <= 0 ||
        !Number.isFinite(tideEarliest.getTime()) ||
        !Number.isFinite(tideLatest.getTime())
      ) {
        failed++;
        conflicts.push({
          callId: call._id.toString(),
          conflictingCallIds: [],
          reason: 'Call has an invalid requested window or tide window',
        });
        continue;
      }

      // Find compatible berths
      const compatibleBerths = berths.filter((b: any) => {
        if (vessel.loa > b.length || vessel.draft > b.maxDraft) return false;
        if (vessel.type === 'CONTAINER' && b.craneProfile !== 'GANTRY') return false;
        return true;
      });

      if (compatibleBerths.length === 0) {
        failed++;
        conflicts.push({
          callId: call._id.toString(),
          conflictingCallIds: [],
          reason: 'No compatible berth matches vessel dimensions or crane requirements',
        });
        continue;
      }

      // Score each berth
      const scoredBerths: Array<{ berth: any; score: number; window: TimeWindow }> = [];

      for (const berth of compatibleBerths) {
        const berthId = (berth as any)._id.toString();
        const occupied = occupancyMap.get(berthId) || [];

        const window = this.findEarliestWindow(
          tideEarliest,
          tideLatest,
          new Date(call.requestedETA),
          new Date(call.requestedETD),
          occupied,
          durationMs
        );

        if (!window) continue;

        let score = 0;
        const deviationMs = Math.abs(new Date(window.start).getTime() - new Date(call.requestedETA).getTime());
        score += (deviationMs / (1000 * 60 * 60)) * 10;

        const preferredBerthIds = (shippingLine?.preferredBerthIds || []).map((id: any) => id.toString());
        if (preferredBerthIds.includes(berthId)) {
          score -= 50;
        }

        scoredBerths.push({ berth, score, window });
      }

      if (scoredBerths.length === 0) {
        failed++;
        const conflictingCalls = await this.findConflicts(
          compatibleBerths.map((b: any) => (b as any)._id),
          tideEarliest,
          tideLatest
        );
        conflicts.push({
          callId: call._id.toString(),
          conflictingCallIds: conflictingCalls.map((c: any) => c.id),
          reason: 'No feasible window on any compatible berth',
        });
        continue;
      }

      scoredBerths.sort((a, b) => a.score - b.score);
      const best = scoredBerths[0];

      // Commit under the berth lock. A manual assignment (or another optimizer run)
      // may have taken this slot since the occupancy map was built, so the database
      // is checked again and the call is re-planned if it clashes.
      const bestBerthId = (best.berth as any)._id.toString();
      const start = new Date(best.window.start);
      const end = new Date(best.window.end);

      const outcome = await withBerthLock(bestBerthId, async () => {
        const clashes = await findBerthConflicts(bestBerthId, start, end, call._id);
        if (clashes.length > 0) {
          for (const c of clashes) {
            if (!occupancyMap.has(bestBerthId)) occupancyMap.set(bestBerthId, []);
            occupancyMap.get(bestBerthId)!.push({
              start: new Date(c.assignedWindow!.start),
              end: new Date(c.assignedWindow!.end),
              callId: c._id.toString(),
            });
          }
          return 'clash' as const;
        }
        const res = await VesselCall.updateOne(
          { _id: call._id, status: VesselCallStatus.REQUESTED },
          {
            $set: {
              assignedBerthId: (best.berth as any)._id,
              assignedWindow: best.window,
              status: VesselCallStatus.CONFIRMED,
            },
          }
        );
        return res.modifiedCount === 1 ? ('done' as const) : ('gone' as const);
      });

      if (outcome === 'gone') continue; // confirmed or cancelled by someone else meanwhile

      if (outcome === 'clash') {
        const attempts = (retries.get(call._id.toString()) ?? 0) + 1;
        retries.set(call._id.toString(), attempts);
        if (attempts <= MAX_REPLANS) {
          pendingCalls.splice(i + 1, 0, call); // plan this call again, now with the clash known
        } else {
          failed++;
          conflicts.push({
            callId: call._id.toString(),
            conflictingCallIds: [],
            reason: 'Berth was booked concurrently; run the optimizer again',
          });
        }
        continue;
      }

      // Update occupancy map
      if (!occupancyMap.has(bestBerthId)) {
        occupancyMap.set(bestBerthId, []);
      }
      occupancyMap.get(bestBerthId)!.push({ start, end, callId: call._id.toString() });

      optimized++;
    }

    return { optimized, failed, conflicts };
  }
}