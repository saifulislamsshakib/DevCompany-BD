import mongoose from 'mongoose';
import { JOB_STATUSES, MONITORING_SOURCES } from '../config/constants.js';

const jobSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    jobTitle: {
      type: String,
      required: [true, 'Job title is required.'],
      trim: true,
      maxlength: [200, 'Job title cannot exceed 200 characters.'],
    },
    jobUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [700, 'Job URL cannot exceed 700 characters.'],
    },
    canonicalUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [700, 'Canonical URL cannot exceed 700 characters.'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [3000, 'Description cannot exceed 3000 characters.'],
    },
    source: {
      type: String,
      enum: {
        values: MONITORING_SOURCES,
        message: 'Invalid job source.',
      },
      required: true,
    },
    location: {
      type: String,
      trim: true,
      default: '',
      maxlength: [160, 'Location cannot exceed 160 characters.'],
    },
    employmentType: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Employment type cannot exceed 80 characters.'],
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    firstDetectedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    sourceJobId: {
      type: String,
      trim: true,
      default: '',
      maxlength: [200, 'Source job ID cannot exceed 200 characters.'],
    },
    fingerprint: {
      type: String,
      required: true,
      trim: true,
      maxlength: [128, 'Fingerprint cannot exceed 128 characters.'],
    },
    status: {
      type: String,
      enum: JOB_STATUSES,
      default: 'active',
    },
  },
  {
    timestamps: true,
  }
);

jobSchema.index({ userId: 1, companyId: 1, fingerprint: 1 }, { unique: true });
jobSchema.index({ userId: 1, status: 1, firstDetectedAt: -1 });
jobSchema.index({ userId: 1, companyId: 1, canonicalUrl: 1 });

const Job = mongoose.model('Job', jobSchema);

export default Job;
