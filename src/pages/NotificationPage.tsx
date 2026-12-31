import { useEffect, useState } from "react";
import { core } from "@tauri-apps/api";

interface Notification {
  notification_id: number;
  user_id: number;
  message: string;
  is_read: boolean;
  created_at: string;
}

function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [userId, setUserId] = useState<number | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem("loggedUser");
    if (stored) {
      const user = JSON.parse(stored);
      console.log("user id in notif page:", user.user_id);
      setUserId(user?.user_id);
      fetchNotifications(user?.user_id);
    }
  }, []);

  const fetchNotifications = async (id: number) => {
    try {
      const res = await core.invoke<{ status: string; data: Notification[] }>(
        "get_notifications",
        { userId: id }
      );
      setNotifications(res.data);
    } catch (err) {
      console.error("Failed to fetch notifications", err);
    }
  };

  const markAsRead = async (id: number) => {
    try {
      await core.invoke("mark_notification_as_read", { notificationId: id });
      setNotifications((prev) =>
        prev.map((notif) =>
          notif.notification_id === id ? { ...notif, is_read: true } : notif
        )
      );
    } catch (err) {
      console.error("Failed to mark notification as read", err);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-13">
      <h1 className="text-3xl font-bold mb-4 text-red-600">Notifications</h1>
      {notifications.length === 0 ? (
        <p className="text-gray-500">You have no notifications.</p>
      ) : (
        <ul className="space-y-4">
          {notifications.map((notif) => (
            <li
              key={notif.notification_id}
              className={`p-4 border rounded shadow-sm flex justify-between items-start gap-4 my-4 ${
                notif.is_read ? "bg-gray-100" : "bg-white"
              }`}
            >
              <div>
                <p className="text-gray-800 font-medium">{notif.message}</p>
                <p className="text-xs text-gray-500">
                  {new Date(notif.created_at).toLocaleString()}
                </p>
              </div>
              {!notif.is_read && (
                <button
                  onClick={() => markAsRead(notif.notification_id)}
                  className="text-sm text-blue-600 hover:underline"
                >
                  Mark as Read
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default NotificationsPage;
