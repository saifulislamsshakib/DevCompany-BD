import mongoose from 'mongoose';
import { NOTIFICATION_TYPES } from '../config/constants.js';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      default: null,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'Notification title is required.'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters.'],
    },
    message: {
      type: String,
      required: [true, 'Notification message is required.'],
      trim: true,
      maxlength: [500, 'Message cannot exceed 500 characters.'],
    },
    jobUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [700, 'Job URL cannot exceed 700 characters.'],
    },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: 'new_job',
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { userId: 1, jobId: 1, type: 1 },
  { unique: true, partialFilterExpression: { jobId: { $ne: null } } }
);

const Notification = mongoose.model('Notification', notificationSchema);

export default Notification;
