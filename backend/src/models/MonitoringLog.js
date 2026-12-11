import mongoose from 'mongoose';

const sourceResultSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ['website', 'linkedin'],
      required: true,
    },
    status: {
      type: String,
      enum: ['success', 'partial', 'unavailable', 'failed'],
      required: true,
    },
    jobsFound: {
      type: Number,
      default: 0,
    },
    newJobs: {
      type: Number,
      default: 0,
    },
    message: {
      type: String,
      default: '',
      maxlength: [500, 'Source message cannot exceed 500 characters.'],
    },
  },
  { _id: false }
);

const monitoringLogSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    source: {
      type: String,
      enum: ['website', 'linkedin', 'all'],
      default: 'all',
    },
    triggeredBy: {
      type: String,
      enum: ['scheduler', 'manual'],
      default: 'scheduler',
    },
    startedAt: {
      type: Date,
      required: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['success', 'partial', 'unavailable', 'failed'],
      required: true,
    },
    jobsFound: {
      type: Number,
      default: 0,
    },
    newJobs: {
      type: Number,
      default: 0,
    },
    errorMessage: {
      type: String,
      default: '',
      maxlength: [1000, 'Error message cannot exceed 1000 characters.'],
    },
    sourceResults: {
      type: [sourceResultSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

monitoringLogSchema.index({ userId: 1, createdAt: -1 });
monitoringLogSchema.index({ companyId: 1, createdAt: -1 });

const MonitoringLog = mongoose.model('MonitoringLog', monitoringLogSchema);

export default MonitoringLog;
