import mongoose, { Document, Schema } from 'mongoose';

export interface IShippingLine extends Document {
  name: string;
  code: string;
  contactEmail: string;
  preferredBerthIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const shippingLineSchema = new Schema<IShippingLine>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 10,
      match: [/^[A-Z0-9]{2,10}$/, 'Code must be 2-10 uppercase alphanumeric characters'],
    },
    contactEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    },
    preferredBerthIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Berth',
      },
    ],
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const ShippingLine = mongoose.model<IShippingLine>('ShippingLine', shippingLineSchema);