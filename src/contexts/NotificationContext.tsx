import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { Notification } from '@/types/task';
import { useAuth } from './AuthContext';
// [LEGACY API / SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
// import api from '@/services/apiService';
// import { socketService } from '@/services/socketService';

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};

export const NotificationProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const fetchNotifications = async () => {
    if (!user) return;
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // try {
    //   const response = await api.get('/notifications', { params: { limit: 50 } });
    //   const list: any[] = response.data.notifications ?? [];
    //   const fetchedNotifications: Notification[] = list.map((n: any) => ({
    //     ...n,
    //     isRead: n.read,
    //     createdAt: n.timestamp,
    //   }));
    //   setNotifications(fetchedNotifications);
    // } catch (error) {
    //   console.error('Error fetching notifications:', error);
    // }
  };

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }

    // [LEGACY API / SOCKET - COMMENTED OUT FOR FIREBASE MIGRATION]
    // fetchNotifications();
    // socketService.joinUserRoom(user.id);
    //
    // const handleNotification = (data: any) => {
    //   setNotifications(prev => [
    //     {
    //       ...data,
    //       isRead: data.read || false,
    //       createdAt: data.timestamp || new Date().toISOString(),
    //     },
    //     ...prev
    //   ]);
    // };
    //
    // const handleProStatus = () => {
    //   window.dispatchEvent(new CustomEvent('auth-refresh-required'));
    // };
    //
    // socketService.on('notification-received', handleNotification);
    // socketService.on('pro-status-changed', handleProStatus);
    // const pollInterval = setInterval(fetchNotifications, 30_000);
    //
    // return () => {
    //   socketService.off('notification-received', handleNotification);
    //   socketService.off('pro-status-changed', handleProStatus);
    //   clearInterval(pollInterval);
    // };
  }, [user]);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const markAsRead = async (notificationId: string) => {
    if (!user) return;
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // await api.put(`/notifications/${notificationId}/read`);
    setNotifications(prev =>
      prev.map(n => (n.id === notificationId ? { ...n, isRead: true } : n))
    );
  };

  const markAllAsRead = async () => {
    if (!user) return;
    // [LEGACY API - COMMENTED OUT FOR FIREBASE MIGRATION]
    // await api.put('/notifications/read-all');
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        markAsRead,
        markAllAsRead,
        refreshNotifications: fetchNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export default NotificationProvider;
