import mongoose from 'mongoose';

// ============================================================
// MongoDB Atlas Connection
// ============================================================

let isConnected = false;

export async function connectMongo(): Promise<void> {
  if (isConnected) {
    return;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set in environment variables');
  }

  mongoose.set('strictQuery', true);

  mongoose.connection.on('connected', () => {
    console.log('🍃 MongoDB: Connected to Atlas');
    isConnected = true;
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('⚠️  MongoDB: Disconnected');
    isConnected = false;
  });

  mongoose.connection.on('error', err => {
    console.error('❌ MongoDB error:', err.message);
  });

  await mongoose.connect(uri, {
    dbName: 'SheryCraft',
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
  });
}

export { mongoose };
