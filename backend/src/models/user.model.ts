import mongoose, { Document, Schema } from 'mongoose';
import { UserRole, UserRoleValues } from '@port-management/shared';

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  role: UserRole;
  shippingLineId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email format'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false, // Don't include in queries by default
    },
    role: {
      type: String,
      enum: UserRoleValues,
      required: true,
    },
    shippingLineId: {
      type: Schema.Types.ObjectId,
      ref: 'ShippingLine',
      required: function (this: IUser) {
        return this.role === UserRole.SHIPPING_AGENT;
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Indexes are created in db.ts createIndexes()

export const User = mongoose.model<IUser>('User', userSchema);