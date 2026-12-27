import dns from 'node:dns';
import mongoose from 'mongoose';
import { ENV } from './env';

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

function isLoopbackOnlyDns(): boolean {
  const servers = dns.getServers();
  return servers.length > 0 && servers.every((s) => s === '127.0.0.1' || s === '::1' || s.startsWith('127.'));
}

function applyPublicDnsFallback(reason: string): void {
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    console.warn(`ℹ️  ${reason} — using public DNS (8.8.8.8, 1.1.1.1) for MongoDB SRV lookup.`);
  } catch (err: any) {
    console.warn('Could not apply DNS fallback:', err?.message || err);
  }
}

export const connectDB = async (): Promise<boolean> => {
  if (!ENV.MONGODB_URI) {
    console.warn(`
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
⚠️  MONGODB_URI is not set in environment (.env)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Set MONGODB_URI in your .env file to enable persistent storage.
Never commit database credentials in source code!
App will run with graceful fallback responses until configured.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    `);
    return false;
  }

  // On Windows machines where Node's c-ares DNS defaults to loopback (127.0.0.1) with no local DNS service,
  // mongodb+srv:// SRV lookups fail with querySrv ECONNREFUSED.
  const isSrv = ENV.MONGODB_URI.startsWith('mongodb+srv://');
  if (isSrv && isLoopbackOnlyDns()) {
    applyPublicDnsFallback('Node DNS is pointing only to loopback (127.0.0.1)');
  }

  const options = {
    maxPoolSize: 50,
    minPoolSize: 5,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    bufferTimeoutMS: 5000,
  };

  try {
    mongoose.set('strictQuery', true);
    mongoose.connection.on('error', (err) => {
      console.error('MongoDB runtime error:', err.message);
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️  MongoDB disconnected.');
    });

    await mongoose.connect(ENV.MONGODB_URI, options);
    console.log('✅ Connected to MongoDB');
    return true;
  } catch (err: any) {
    // One automatic retry with public DNS if SRV lookup was refused
    if (isSrv && String(err?.message || '').includes('querySrv ECONNREFUSED')) {
      applyPublicDnsFallback('querySrv ECONNREFUSED received');
      try {
        await mongoose.connect(ENV.MONGODB_URI, options);
        console.log('✅ Connected to MongoDB (via public DNS fallback)');
        return true;
      } catch (retryErr: any) {
        console.error('❌ MongoDB connection failed after DNS fallback:', retryErr.message);
        console.warn('App will serve read-only fallback mode until MongoDB is reachable.');
        return false;
      }
    }

    console.error('❌ MongoDB connection failed:', err.message);
    console.warn('App will serve read-only fallback mode until MongoDB is reachable.');
    return false;
  }
};

export const disconnectDB = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
