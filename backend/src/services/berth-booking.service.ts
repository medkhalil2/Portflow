import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Types } from 'mongoose';
import { Berth, VesselCall } from '../models/index.js';
import { VesselCallStatus } from '@port-management/shared';
import { AppError } from '../middleware/error.js';

const LEASE_MS = 15_000; // a crashed holder frees the berth after this long
const WAIT_MS = 5_000; // how long a caller queues for the lock before giving up
const RETRY_MS = 40;

/**
 * Runs `fn` while holding a lock on one berth, shared by every request and
 * process through the berth document itself.
 *
 * Booking is check-then-write across two documents (conflict query, then the call
 * update), and Mongo cannot enforce "no overlapping windows" with an index. Two
 * requests that both passed the check before either wrote would both confirm. The
 * lock serialises them, so the second check sees the first booking. The lease
 * expires on its own, so a crash cannot leave a berth locked forever.
 */
export async function withBerthLock<T>(berthId: string | Types.ObjectId, fn: () => Promise<T>): Promise<T> {
  const token = randomUUID();
  const deadline = Date.now() + WAIT_MS;

  for (;;) {
    const now = new Date();
    const acquired = await Berth.findOneAndUpdate(
      { _id: berthId, $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }] },
      { $set: { lockedUntil: new Date(now.getTime() + LEASE_MS), lockToken: token } },
      { projection: { _id: 1 }, timestamps: false }
    );
    if (acquired) break;

    if (!(await Berth.exists({ _id: berthId }))) {
      throw new AppError(404, 'Berth not found', 'BERTH_NOT_FOUND');
    }
    if (Date.now() >= deadline) {
      throw new AppError(409, 'Berth is being updated by another request, please retry', 'BERTH_BUSY');
    }
    await sleep(RETRY_MS);
  }

  try {
    return await fn();
  } finally {
    // Matching on the token means an expired lease taken over by someone else is not released from under them.
    await Berth.updateOne(
      { _id: berthId, lockToken: token },
      { $set: { lockedUntil: null, lockToken: null } },
      { timestamps: false }
    );
  }
}

/** CONFIRMED/BERTHED calls on a berth that overlap [start, end), other than `exceptCallId`. */
export function findBerthConflicts(berthId: Types.ObjectId | string, start: Date, end: Date, exceptCallId: Types.ObjectId | string) {
  return VesselCall.find({
    _id: { $ne: exceptCallId },
    assignedBerthId: berthId,
    status: { $in: [VesselCallStatus.CONFIRMED, VesselCallStatus.BERTHED] },
    'assignedWindow.start': { $lt: end },
    'assignedWindow.end': { $gt: start },
  })
    .select('assignedWindow')
    .lean();
}

/**
 * Confirms a REQUESTED call onto a berth window. The conflict check and the write
 * both happen under the berth lock, and the write only applies while the call is
 * still REQUESTED.
 */
export async function assignCallToBerth(callId: Types.ObjectId | string, berthId: Types.ObjectId | string, start: Date, end: Date) {
  return withBerthLock(berthId, async () => {
    const conflicts = await findBerthConflicts(berthId, start, end, callId);
    if (conflicts.length > 0) {
      throw new AppError(409, 'Berth has conflicting assignments', 'BERTH_CONFLICT', {
        conflicts: conflicts.map((c) => ({ id: c._id.toString(), assignedWindow: c.assignedWindow })),
      });
    }

    const updated = await VesselCall.findOneAndUpdate(
      { _id: callId, status: VesselCallStatus.REQUESTED },
      {
        $set: {
          assignedBerthId: berthId,
          assignedWindow: { start, end },
          status: VesselCallStatus.CONFIRMED,
        },
      },
      { new: true, runValidators: true }
    )
      .populate('vesselId', 'name imo loa beam draft type')
      .populate('shippingLineId', 'name code')
      .populate('assignedBerthId', 'code name length maxDraft');

    if (!updated) {
      throw new AppError(409, 'Vessel call is no longer REQUESTED', 'INVALID_STATUS');
    }
    return updated;
  });
}
