import mongoose from 'mongoose';
import {
  COMPANY_CATEGORIES,
  MONITORING_SOURCES,
  MONITORING_STATUSES,
} from '../config/constants.js';

const sourceStatusSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: MONITORING_STATUSES,
      default: 'idle',
    },
    message: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Source status message cannot exceed 500 characters.'],
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const companySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required.'],
      trim: true,
      maxlength: [160, 'Company name cannot exceed 160 characters.'],
    },
    website: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Website URL cannot exceed 500 characters.'],
    },
    careerPageUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Career page URL cannot exceed 500 characters.'],
    },
    linkedinUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'LinkedIn URL cannot exceed 500 characters.'],
    },
    category: {
      type: String,
      enum: {
        values: COMPANY_CATEGORIES,
        message: 'Invalid company category.',
      },
      default: 'Software Development',
    },
    location: {
      type: String,
      trim: true,
      default: '',
      maxlength: [120, 'Location cannot exceed 120 characters.'],
    },
    isFavorite: {
      type: Boolean,
      default: false,
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: [2000, 'Notes cannot exceed 2000 characters.'],
    },
    monitoringEnabled: {
      type: Boolean,
      default: false,
    },
    monitoringSources: {
      type: [String],
      enum: {
        values: MONITORING_SOURCES,
        message: 'Invalid monitoring source.',
      },
      default: ['website', 'linkedin'],
    },
    lastMonitoredAt: {
      type: Date,
      default: null,
    },
    nextMonitoringAt: {
      type: Date,
      default: null,
    },
    lastMonitoringStatus: {
      type: String,
      enum: MONITORING_STATUSES,
      default: 'idle',
    },
    lastMonitoringError: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Monitoring error cannot exceed 500 characters.'],
    },
    sourceStatuses: {
      website: { type: sourceStatusSchema, default: () => ({}) },
      linkedin: { type: sourceStatusSchema, default: () => ({}) },
    },
  },
  {
    timestamps: true,
  }
);

companySchema.index({ userId: 1, companyName: 1 });
companySchema.index({ userId: 1, category: 1 });
companySchema.index({ userId: 1, isFavorite: 1 });
companySchema.index({ userId: 1, lastCheckedAt: 1 });
companySchema.index({ monitoringEnabled: 1, nextMonitoringAt: 1 });

const Company = mongoose.model('Company', companySchema);

export default Company;
