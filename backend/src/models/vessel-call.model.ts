import mongoose, { Document, Schema } from 'mongoose';
import { VesselCallStatus, TimeWindow, TideWindow } from '@port-management/shared';

export interface IVesselCall extends Document {
  vesselId: mongoose.Types.ObjectId;
  shippingLineId: mongoose.Types.ObjectId;
  requestedETA: Date;
  requestedETD: Date;
  assignedBerthId?: mongoose.Types.ObjectId | null;
  assignedWindow?: TimeWindow | null;
  actualETA?: Date | null;
  actualETD?: Date | null;
  status: VesselCallStatus;
  priority: number; // 1-5
  tideWindow: TideWindow;
  createdAt: Date;
  updatedAt: Date;
}

const timeWindowSchema = new Schema<TimeWindow>(
  {
    start: { type: Date, required: true },
    end: { type: Date, required: true },
  },
  { _id: false }
);

const tideWindowSchema = new Schema(
  {
    start: { type: Date },
    end: { type: Date },
    earliest: { type: Date },
    latest: { type: Date },
  },
  { _id: false }
);

const vesselCallSchema = new Schema<IVesselCall>(
  {
    vesselId: {
      type: Schema.Types.ObjectId,
      ref: 'Vessel',
      required: true,
      index: true,
    },
    shippingLineId: {
      type: Schema.Types.ObjectId,
      ref: 'ShippingLine',
      required: true,
      index: true,
    },
    requestedETA: {
      type: Date,
      required: true,
      index: true,
    },
    requestedETD: {
      type: Date,
      required: true,
    },
    assignedBerthId: {
      type: Schema.Types.ObjectId,
      ref: 'Berth',
      default: null,
      index: true,
    },
    assignedWindow: {
      type: timeWindowSchema,
      default: null,
    },
    actualETA: {
      type: Date,
      default: null,
    },
    actualETD: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['REQUESTED', 'CONFIRMED', 'BERTHED', 'DEPARTED', 'CANCELLED'],
      default: 'REQUESTED',
      index: true,
    },
    priority: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      default: 3,
    },
    tideWindow: {
      type: tideWindowSchema,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

vesselCallSchema.pre('validate', function () {
  if (this.tideWindow) {
    const tw = this.tideWindow as any;
    if (tw.earliest && !tw.start) tw.start = tw.earliest;
    if (tw.latest && !tw.end) tw.end = tw.latest;
    if (tw.start && !tw.earliest) tw.earliest = tw.start;
    if (tw.end && !tw.latest) tw.latest = tw.end;
  }
});

// Compound indexes for common queries
vesselCallSchema.index({ status: 1, requestedETA: 1 });
vesselCallSchema.index({ assignedBerthId: 1, status: 1 });
vesselCallSchema.index({ shippingLineId: 1, status: 1 });
vesselCallSchema.index({ priority: -1, requestedETA: 1 });

export const VesselCall = mongoose.model<IVesselCall>('VesselCall', vesselCallSchema);