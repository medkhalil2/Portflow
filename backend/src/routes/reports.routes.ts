import { Router } from 'express';
import { Types } from 'mongoose';
import { VesselCall, Berth } from '../models/index.js';
import { authenticate, AuthenticatedRequest, authorize } from '../middleware/auth.js';
import { asyncHandler, AppError } from '../middleware/error.js';
import { UserRole, VesselCallStatus, VesselType, TurnaroundReport } from '@port-management/shared';
import { queryString, parseDate } from '../middleware/sanitize.js';
import { buildUtilizationReport } from '../services/utilization.service.js';

const router = Router();

router.use(authenticate);
router.use(authorize(UserRole.PORT_OPS));

const DEFAULT_RANGE_MS = 30 * 24 * 60 * 60 * 1000;

/** Parses `dateFrom`/`dateTo` (default: last 30 days); rejects unparseable or inverted ranges. */
function parseRange(query: Record<string, unknown>): { startDate: Date; endDate: Date } {
  const rawFrom = queryString(query.dateFrom);
  const rawTo = queryString(query.dateTo);
  const from = parseDate(rawFrom);
  const to = parseDate(rawTo);

  if ((rawFrom && !from) || (rawTo && !to)) {
    throw new AppError(400, 'dateFrom/dateTo must be valid dates', 'INVALID_DATE');
  }
  const startDate = from ?? new Date(Date.now() - DEFAULT_RANGE_MS);
  const endDate = to ?? new Date();
  if (endDate <= startDate) {
    throw new AppError(400, 'dateTo must be after dateFrom', 'INVALID_DATE_RANGE');
  }
  return { startDate, endDate };
}

function parseBerthId(value: unknown): string | undefined {
  const id = queryString(value);
  if (id && !Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid berthId', 'INVALID_ID');
  }
  return id;
}

// GET /api/reports/utilization - Berth utilization report
router.get(
  '/utilization',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { startDate, endDate } = parseRange(req.query);
    const report = await buildUtilizationReport(startDate, endDate, parseBerthId(req.query.berthId));
    res.json({ data: report });
  })
);

// GET /api/reports/turnaround - Vessel turnaround time report
router.get(
  '/turnaround',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { startDate, endDate } = parseRange(req.query);
    const vesselType = queryString(req.query.vesselType);

    const filter: Record<string, unknown> = {
      status: VesselCallStatus.DEPARTED,
      actualETA: { $exists: true, $ne: null },
      actualETD: { $exists: true, $ne: null, $gte: startDate, $lte: endDate },
    };

    // `vesselId` is an ObjectId reference, so a `vesselId.type` filter can never
    // match in the query itself; the type filter is applied on the populated vessel.
    const calls = await VesselCall.find(filter)
      .populate('vesselId', 'type')
      .lean();

    // Group by vessel type
    const typeMap = new Map<VesselType, { totalHours: number; count: number; min: number; max: number }>();

    for (const call of calls) {
      // A deleted vessel leaves a null reference after populate().
      const type = (call.vesselId as any)?.type as VesselType | undefined;
      if (!type || (vesselType && type !== vesselType)) continue;

      const actualETA = new Date(call.actualETA!);
      const actualETD = new Date(call.actualETD!);
      const turnaroundHours = (actualETD.getTime() - actualETA.getTime()) / (1000 * 60 * 60);

      if (!typeMap.has(type)) {
        typeMap.set(type, { totalHours: 0, count: 0, min: Infinity, max: -Infinity });
      }
      const stats = typeMap.get(type)!;
      stats.totalHours += turnaroundHours;
      stats.count += 1;
      stats.min = Math.min(stats.min, turnaroundHours);
      stats.max = Math.max(stats.max, turnaroundHours);
    }

    const report: TurnaroundReport[] = [];
    for (const [type, stats] of typeMap) {
      if (stats.count === 0) continue;
      report.push({
        vesselType: type,
        averageTurnaroundHours: Math.round((stats.totalHours / stats.count) * 100) / 100,
        callsCount: stats.count,
        minTurnaroundHours: Math.round(stats.min * 100) / 100,
        maxTurnaroundHours: Math.round(stats.max * 100) / 100,
      });
    }

    report.sort((a, b) => b.averageTurnaroundHours - a.averageTurnaroundHours);

    res.json({ data: report });
  })
);

// GET /api/reports/summary - Dashboard summary stats
router.get(
  '/summary',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const [
      totalBerths,
      occupiedBerths,
      callsToday,
      callsThisWeek,
      activeCalls,
    ] = await Promise.all([
      Berth.countDocuments({ status: { $ne: 'MAINTENANCE' } }),
      Berth.countDocuments({ status: 'OCCUPIED' }),
      VesselCall.countDocuments({
        requestedETA: { $gte: today, $lt: tomorrow },
      }),
      VesselCall.countDocuments({
        requestedETA: { $gte: new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000), $lt: tomorrow },
      }),
      VesselCall.countDocuments({
        status: { $in: [VesselCallStatus.CONFIRMED, VesselCallStatus.BERTHED] },
      }),
    ]);

    // Average turnaround for completed calls this week
    const weekStart = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
    const completedCalls = await VesselCall.find({
      status: VesselCallStatus.DEPARTED,
      actualETA: { $exists: true, $ne: null },
      actualETD: { $exists: true, $ne: null, $gte: weekStart, $lt: tomorrow },
    })
      .select('actualETA actualETD')
      .lean();

    let avgTurnaround = 0;
    if (completedCalls.length > 0) {
      const totalHours = completedCalls.reduce((sum, call) => {
        return sum + (new Date(call.actualETD!).getTime() - new Date(call.actualETA!).getTime()) / (1000 * 60 * 60);
      }, 0);
      avgTurnaround = Math.round((totalHours / completedCalls.length) * 100) / 100;
    }

    // Utilization percentage
    const utilizationPercent = totalBerths > 0 ? Math.round((occupiedBerths / totalBerths) * 100) : 0;

    res.json({
      data: {
        totalBerths,
        occupiedBerths,
        freeBerths: totalBerths - occupiedBerths,
        utilizationPercent,
        callsToday,
        callsThisWeek,
        activeCalls,
        avgTurnaroundHours: avgTurnaround,
      },
    });
  })
);

// GET /api/reports/export/csv - Export utilization as CSV
router.get(
  '/export/csv',
  asyncHandler(async (req: AuthenticatedRequest, res) => {
    const { startDate, endDate } = parseRange(req.query);
    const report = await buildUtilizationReport(startDate, endDate, parseBerthId(req.query.berthId));

    const berths = await Berth.find().select('name').lean();
    const berthNames = new Map(berths.map((b) => [b._id.toString(), b.name]));

    // Quote every cell, double embedded quotes, and neutralise formula prefixes so
    // a berth name such as `=HYPERLINK(...)` is not executed by a spreadsheet.
    const cell = (value: string | number): string => {
      const text = String(value);
      const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const rows: Array<Array<string | number>> = [
      ['Berth Code', 'Berth Name', 'Date', 'Occupied Hours', 'Total Hours', 'Utilization %', 'Calls Count'],
      ...report.map((r) => [
        r.berthCode,
        berthNames.get(r.berthId) ?? '',
        r.date,
        r.occupiedHours,
        r.totalHours,
        r.utilizationPercent,
        r.callsCount,
      ]),
    ];
    const csv = rows.map((row) => row.map(cell).join(',')).join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="berth-utilization-${startDate.toISOString().split('T')[0]}-to-${endDate.toISOString().split('T')[0]}.csv"`
    );
    res.send(csv);
  })
);

export default router;
