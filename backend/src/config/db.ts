import mongoose from 'mongoose';
import { env } from './env.js';

let cachedConnection: typeof mongoose | null = null;

export async function connectDB(): Promise<typeof mongoose> {
  if (cachedConnection) {
    return cachedConnection;
  }

  try {
    const conn = await mongoose.connect(env.MONGODB_URI, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    cachedConnection = conn;

    // Create indexes
    await createIndexes();

    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error('MongoDB connection error:', error);
    process.exit(1);
  }
}

async function createIndexes(): Promise<void> {
  // User indexes
  await mongoose.model('User').collection.createIndex({ email: 1 }, { unique: true });
  await mongoose.model('User').collection.createIndex({ role: 1 });

  // ShippingLine indexes
  await mongoose.model('ShippingLine').collection.createIndex({ code: 1 }, { unique: true });
  await mongoose.model('ShippingLine').collection.createIndex({ name: 1 });

  // Vessel indexes
  await mongoose.model('Vessel').collection.createIndex({ imo: 1 }, { unique: true });
  await mongoose.model('Vessel').collection.createIndex({ operatorId: 1 });
  await mongoose.model('Vessel').collection.createIndex({ name: 1 });

  // Berth indexes
  await mongoose.model('Berth').collection.createIndex({ code: 1 }, { unique: true });
  await mongoose.model('Berth').collection.createIndex({ status: 1 });

  // VesselCall indexes
  await mongoose.model('VesselCall').collection.createIndex({ vesselId: 1 });
  await mongoose.model('VesselCall').collection.createIndex({ shippingLineId: 1 });
  await mongoose.model('VesselCall').collection.createIndex({ status: 1 });
  await mongoose.model('VesselCall').collection.createIndex({ assignedBerthId: 1 });
  await mongoose.model('VesselCall').collection.createIndex({ requestedETA: 1, requestedETD: 1 });
  await mongoose.model('VesselCall').collection.createIndex({ priority: -1, requestedETA: 1 });

  console.log('Database indexes created');
}

export async function disconnectDB(): Promise<void> {
  if (cachedConnection) {
    await mongoose.disconnect();
    cachedConnection = null;
    console.log('MongoDB disconnected');
  }
}