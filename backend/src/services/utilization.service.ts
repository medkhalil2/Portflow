import { Types } from 'mongoose';
import { VesselCall, Berth } from '../models/index.js';
import { VesselCallStatus, UtilizationReport } from '@port-management/shared';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export interface OccupancySpan {
  berthId: string;
  start: Date;
  end: Date;
}

export type DayBuckets = Map<string, { occupiedMs: number; calls: number }>;

/**
 * Splits each span into UTC calendar days, clipped to [rangeStart, rangeEnd].
 *
 * Days are UTC on purpose: the keys are `YYYY-MM-DD` strings built with
 * `toISOString()`. Bucketing on server-local midnight and then formatting as UTC
 * shifted every key by a day on any server east of UTC.
 */
export function bucketOccupancyByDay(
  spans: OccupancySpan[],
  rangeStart: Date,
  rangeEnd: Date
): Map<string, DayBuckets> {
  const result = new Map<string, DayBuckets>();

  for (const span of spans) {
    const start = Math.max(span.start.getTime(), rangeStart.getTime());
    const end = Math.min(span.end.getTime(), rangeEnd.getTime());
    if (!(end > start)) continue;

    let days = result.get(span.berthId);
    if (!days) {
      days = new Map();
      result.set(span.berthId, days);
    }

    for (let dayStart = Math.floor(start / DAY_MS) * DAY_MS; dayStart < end; dayStart += DAY_MS) {
      const overlap = Math.min(dayStart + DAY_MS, end) - Math.max(dayStart, start);
      const key = new Date(dayStart).toISOString().slice(0, 10);
      const bucket = days.get(key) ?? { occupiedMs: 0, calls: 0 };
      bucket.occupiedMs += overlap;
      bucket.calls += 1;
      days.set(key, bucket);
    }
  }

  return result;
}

/** Per-berth, per-day utilization for assigned calls overlapping [startDate, endDate]. */
export async function buildUtilizationReport(
  startDate: Date,
  endDate: Date,
  berthId?: string
): Promise<UtilizationReport[]> {
  const filter: Record<string, unknown> = {
    status: { $in: [VesselCallStatus.CONFIRMED, VesselCallStatus.BERTHED, VesselCallStatus.DEPARTED] },
    assignedBerthId: berthId ? new Types.ObjectId(berthId) : { $ne: null },
    'assignedWindow.start': { $lt: endDate },
    'assignedWindow.end': { $gt: startDate },
  };

  const [calls, berths] = await Promise.all([
    VesselCall.find(filter).select('assignedBerthId assignedWindow').lean(),
    Berth.find(berthId ? { _id: berthId } : {}).lean(),
  ]);

  const spans: OccupancySpan[] = calls.map((call) => ({
    berthId: call.assignedBerthId!.toString(),
    start: new Date(call.assignedWindow!.start),
    end: new Date(call.assignedWindow!.end),
  }));
  const buckets = bucketOccupancyByDay(spans, startDate, endDate);

  const report: UtilizationReport[] = [];
  for (const berth of berths) {
    const id = berth._id.toString();
    for (const [date, data] of buckets.get(id) ?? []) {
      const occupiedHours = data.occupiedMs / HOUR_MS;
      report.push({
        berthId: id,
        berthCode: berth.code,
        date,
        occupiedHours: Math.round(occupiedHours * 100) / 100,
        totalHours: 24,
        utilizationPercent: Math.round(Math.min(100, (occupiedHours / 24) * 100) * 100) / 100,
        callsCount: data.calls,
      });
    }
  }

  report.sort((a, b) => a.date.localeCompare(b.date) || a.berthCode.localeCompare(b.berthCode));
  return report;
}
