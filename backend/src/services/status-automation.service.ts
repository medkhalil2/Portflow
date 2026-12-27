import cron from 'node-cron';
import { Types } from 'mongoose';
import { VesselCall, Berth } from '../models/index.js';
import { VesselCallStatus, BerthStatus } from '@port-management/shared';
import { emitBerthStatus, emitCallUpdated, emitCallUpdatedToShippingLine } from '../websocket/server.js';

interface CallRef {
  _id: Types.ObjectId;
  actualETA?: Date | null;
  actualETD?: Date | null;
}

export class StatusAutomationService {
  private job: cron.ScheduledTask | null = null;
  private running = false;

  start(): void {
    // Run every 5 minutes
    this.job = cron.schedule('*/5 * * * *', async () => {
      // A slow run must not overlap the next tick.
      if (this.running) return;
      this.running = true;
      try {
        console.log('[StatusAutomation] Running status checks...');
        await this.updateStatuses();
      } finally {
        this.running = false;
      }
    });

    console.log('[StatusAutomation] Started (every 5 minutes)');
  }

  stop(): void {
    if (this.job) {
      this.job.stop();
      this.job = null;
      console.log('[StatusAutomation] Stopped');
    }
  }

  private async updateStatuses(): Promise<void> {
    const now = new Date();

    try {
      // 1. REQUESTED -> CONFIRMED (if assigned and ETA is near - within 2 hours)
      const requestedCalls = await VesselCall.find({
        status: VesselCallStatus.REQUESTED,
        assignedBerthId: { $exists: true, $ne: null },
        assignedWindow: { $exists: true, $ne: null },
      }).populate('vesselId', 'name').populate('shippingLineId', 'name code').populate('assignedBerthId', 'code name').lean();

      for (const call of requestedCalls) {
        const windowStart = new Date(call.assignedWindow!.start);
        const twoHoursBefore = new Date(windowStart.getTime() - 2 * 60 * 60 * 1000);

        if (now >= twoHoursBefore && now < windowStart) {
          await this.transitionToConfirmed(call);
        }
      }

      // 2. CONFIRMED -> BERTHED (if current time is within assigned window)
      const confirmedCalls = await VesselCall.find({
        status: VesselCallStatus.CONFIRMED,
        assignedWindow: { $exists: true, $ne: null },
      }).populate('vesselId', 'name').populate('shippingLineId', 'name code').populate('assignedBerthId', 'code name').lean();

      for (const call of confirmedCalls) {
        const windowStart = new Date(call.assignedWindow!.start);
        const windowEnd = new Date(call.assignedWindow!.end);

        // Not bounded by windowEnd: a call whose whole window passed while the job
        // was not running would otherwise stay CONFIRMED forever. Step 3 below then
        // departs it in the same run.
        if (now >= windowStart) {
          await this.transitionToBerthed(call, now > windowEnd ? windowStart : now);
        }
      }

      // 3. BERTHED -> DEPARTED (if past ETD)
      const berthedCalls = await VesselCall.find({
        status: VesselCallStatus.BERTHED,
        assignedWindow: { $exists: true, $ne: null },
      }).populate('vesselId', 'name').populate('shippingLineId', 'name code').populate('assignedBerthId', 'code name').lean();

      for (const call of berthedCalls) {
        const windowEnd = new Date(call.assignedWindow!.end);
        const gracePeriod = new Date(windowEnd.getTime() + 30 * 60 * 1000); // 30 min grace

        if (now > gracePeriod) {
          await this.transitionToDeparted(call, now);
        }
      }

      // 4. Update berth statuses based on current assignments
      await this.updateBerthStatuses();

    } catch (error) {
      console.error('[StatusAutomation] Error during status update:', error);
    }
  }

  /**
   * Moves a call from `from` to `set.status`. The update is matched on the status
   * that was read, so a change made in the meantime (an operator cancelling the
   * call, an overlapping run) is not overwritten.
   */
  private async transition(call: CallRef, from: VesselCallStatus, set: Record<string, unknown>): Promise<void> {
    const updated = await VesselCall.findOneAndUpdate(
      { _id: call._id, status: from },
      { $set: set },
      { new: true }
    ).populate('vesselId', 'name').populate('shippingLineId', 'name code').populate('assignedBerthId', 'code name');

    if (updated) {
      console.log(`[StatusAutomation] Call ${call._id} -> ${set.status}`);
      this.emitEvents(updated);
    }
  }

  private transitionToConfirmed(call: CallRef): Promise<void> {
    return this.transition(call, VesselCallStatus.REQUESTED, { status: VesselCallStatus.CONFIRMED });
  }

  private transitionToBerthed(call: CallRef, arrivedAt: Date): Promise<void> {
    return this.transition(call, VesselCallStatus.CONFIRMED, {
      status: VesselCallStatus.BERTHED,
      actualETA: call.actualETA || arrivedAt,
    });
  }

  private transitionToDeparted(call: CallRef, now: Date): Promise<void> {
    return this.transition(call, VesselCallStatus.BERTHED, {
      status: VesselCallStatus.DEPARTED,
      actualETD: call.actualETD || now,
    });
  }

  private async updateBerthStatuses(): Promise<void> {
    const now = new Date();

    const activeCalls = await VesselCall.find({
      status: { $in: [VesselCallStatus.CONFIRMED, VesselCallStatus.BERTHED] },
      assignedBerthId: { $exists: true, $ne: null },
      assignedWindow: { $exists: true, $ne: null },
    }).populate('vesselId', 'name').lean();

    // berthId -> the call occupying it right now
    const occupants = new Map<string, (typeof activeCalls)[number]>();
    for (const call of activeCalls) {
      if (!call.assignedBerthId) continue;
      const windowStart = new Date(call.assignedWindow!.start);
      const windowEnd = new Date(call.assignedWindow!.end);
      if (now >= windowStart && now <= windowEnd) {
        occupants.set(call.assignedBerthId.toString(), call);
      }
    }

    // Berths in maintenance are left alone, both when reading and when writing.
    const berths = await Berth.find({ status: { $ne: BerthStatus.MAINTENANCE } }).select('_id').lean();
    for (const berth of berths) {
      const berthId = berth._id.toString();
      const occupant = occupants.get(berthId);
      const status = occupant ? BerthStatus.OCCUPIED : BerthStatus.FREE;

      await Berth.updateOne({ _id: berth._id, status: { $ne: BerthStatus.MAINTENANCE } }, { $set: { status } });
      emitBerthStatus({
        berthId,
        status,
        vesselCallId: occupant?._id.toString(),
        vesselName: (occupant?.vesselId as unknown as { name?: string } | null)?.name,
        timestamp: now.toISOString(),
      });
    }
  }

  private emitEvents(call: any): void {
    const now = new Date().toISOString();

    // Emit to berths room
    if (call.assignedBerthId) {
      const berthStatus = call.status === VesselCallStatus.DEPARTED ? BerthStatus.FREE : BerthStatus.OCCUPIED;
      emitBerthStatus({
        berthId: call.assignedBerthId._id.toString(),
        status: berthStatus,
        vesselCallId: call._id.toString(),
        vesselName: call.vesselId?.name,
        timestamp: now,
      });
    }

    // Emit to ops
    emitCallUpdated({
      callId: call._id.toString(),
      status: call.status,
      assignedBerthId: call.assignedBerthId?._id.toString(),
      assignedWindow: call.assignedWindow,
      timestamp: now,
    });

    // Emit to shipping line
    if (call.shippingLineId) {
      emitCallUpdatedToShippingLine(call.shippingLineId._id.toString(), {
        callId: call._id.toString(),
        status: call.status,
        assignedBerthId: call.assignedBerthId?._id.toString(),
        assignedWindow: call.assignedWindow,
        timestamp: now,
      });
    }
  }

  // Manual trigger for testing
  async runOnce(): Promise<void> {
    await this.updateStatuses();
  }
}

// Singleton instance
export const statusAutomationService = new StatusAutomationService();