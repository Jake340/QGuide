// Shows "It's your turn" phone notifications for the Q-Guide check-in page
// and brings the page back when the patient taps one.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    event.waitUntil((async () => {
        const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        const page = pages.find((client) => client.url.includes("/checkin"));
        if (page) return page.focus();
        return self.clients.openWindow("./");
    })());
});
