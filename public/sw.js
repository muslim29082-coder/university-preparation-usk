self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data.json();
  } catch {}
  const messages = {
    Announcement: "A new announcement is available.",
    "New assignment": "You have a new assignment.",
    "Work reviewed": "Your feedback is ready.",
    "Revision requested": "Your work needs revision.",
    "Due tomorrow": "An assignment is due tomorrow.",
    Test: "Push notifications are working.",
  };
  e.waitUntil(
    Promise.all([
      self.registration.showNotification("USK Preparation", {
        body: messages[data.kind] || "You have a new update.",
        icon: "/icon/192.png",
        data: {
          url:
            data.kind === "Announcement" || data.kind === "Test"
              ? "/dashboard"
              : "/todos",
        },
      }),
      self.navigator.setAppBadge?.(data.count || 1)?.catch(() => {}),
    ]),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.openWindow(
      e.notification.data?.url === "/todos" ? "/todos" : "/dashboard",
    ),
  );
});
