import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  fetchNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notificationApi.js';
import { useAuth } from './AuthContext.jsx';

const NotificationContext = createContext(null);

export const NotificationProvider = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [latestNotifications, setLatestNotifications] = useState([]);

  const refreshUnreadCount = useCallback(async () => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      setLatestNotifications([]);
      return;
    }

    try {
      const data = await fetchNotifications({ page: 1, limit: 6 });
      setUnreadCount(data.unreadCount || 0);
      setLatestNotifications(data.notifications || []);
    } catch {
      // Fallback lightweight check
      try {
        const countData = await fetchUnreadNotificationCount();
        setUnreadCount(countData.unreadCount || 0);
      } catch {
        // Ignore transient polling failures
      }
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshUnreadCount();
    if (!isAuthenticated) return undefined;

    const timer = setInterval(refreshUnreadCount, 60000);
    return () => clearInterval(timer);
  }, [isAuthenticated, refreshUnreadCount]);

  const markOneRead = useCallback(
    async (id) => {
      await markNotificationRead(id);
      await refreshUnreadCount();
    },
    [refreshUnreadCount]
  );

  const markAllRead = useCallback(async () => {
    await markAllNotificationsRead();
    await refreshUnreadCount();
  }, [refreshUnreadCount]);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        latestNotifications,
        refreshUnreadCount,
        markOneRead,
        markAllRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used inside NotificationProvider.');
  }
  return ctx;
};
