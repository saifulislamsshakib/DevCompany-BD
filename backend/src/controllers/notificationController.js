import Notification from '../models/Notification.js';
import Company from '../models/Company.js';
import { AppError } from '../middleware/errorHandler.js';
import { isValidObjectId, parsePagination } from '../utils/companyHelpers.js';

export const serializeNotification = (notif, companyMap = new Map()) => {
  const companyId = notif.companyId ? notif.companyId.toString() : '';
  const companyInfo = companyMap.get(companyId);

  return {
    id: notif._id.toString(),
    userId: notif.userId.toString(),
    jobId: notif.jobId ? notif.jobId.toString() : null,
    companyId,
    companyName: companyInfo?.companyName || '',
    title: notif.title,
    message: notif.message,
    jobUrl: notif.jobUrl || '',
    type: notif.type || 'new_job',
    isRead: Boolean(notif.isRead),
    createdAt: notif.createdAt,
    updatedAt: notif.updatedAt,
  };
};

export const listNotifications = async (req, res, next) => {
  try {
    const filter = { userId: req.user._id };
    if (req.query.isRead === 'true') {
      filter.isRead = true;
    } else if (req.query.isRead === 'false') {
      filter.isRead = false;
    }

    const { page, limit, skip } = parsePagination(req.query);

    const [notifications, total, unreadCount, userCompanies] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
      Notification.countDocuments(filter),
      Notification.countDocuments({ userId: req.user._id, isRead: false }),
      Company.find({ userId: req.user._id }, 'companyName'),
    ]);

    const companyMap = new Map(
      userCompanies.map((c) => [c._id.toString(), { companyName: c.companyName }])
    );

    return res.status(200).json({
      notifications: notifications.map((n) => serializeNotification(n, companyMap)),
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return next(err);
  }
};

export const getUnreadNotificationCount = async (req, res, next) => {
  try {
    const unreadCount = await Notification.countDocuments({
      userId: req.user._id,
      isRead: false,
    });

    return res.status(200).json({ unreadCount });
  } catch (err) {
    return next(err);
  }
};

export const markNotificationRead = async (req, res, next) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return next(new AppError(400, 'Invalid notification ID.'));
    }

    const notification = await Notification.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!notification) {
      return next(new AppError(404, 'Notification not found.'));
    }

    if (!notification.isRead) {
      notification.isRead = true;
      await notification.save();
    }

    return res.status(200).json({
      message: 'Notification marked as read.',
      notification: serializeNotification(notification),
    });
  } catch (err) {
    return next(err);
  }
};

export const markAllNotificationsRead = async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );

    return res.status(200).json({
      message: 'All notifications marked as read.',
      modifiedCount: result?.modifiedCount ?? 0,
    });
  } catch (err) {
    return next(err);
  }
};
