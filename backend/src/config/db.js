import mongoose from 'mongoose';

const globalCache = globalThis.__devcompanyDbCache || {
  conn: null,
  promise: null,
};
globalThis.__devcompanyDbCache = globalCache;

export const connectDB = async (uri) => {
  if (!uri) {
    throw new Error('MONGODB_URI is required to connect to MongoDB.');
  }

  if (mongoose.connection.readyState === 1) {
    globalCache.conn = mongoose.connection;
    return mongoose.connection;
  }

  if (!globalCache.promise) {
    mongoose.set('strictQuery', true);
    globalCache.promise = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 10000,
      })
      .then((mongooseInstance) => mongooseInstance.connection)
      .catch((err) => {
        globalCache.promise = null;
        throw err;
      });
  }

  globalCache.conn = await globalCache.promise;
  return globalCache.conn;
};
