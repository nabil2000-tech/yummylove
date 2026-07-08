export function trackInstallEvent(event: string, data?: any) {
  // Replace later with Supabase / Firebase if you want
  console.log("[INSTALL ANALYTICS]", event, data);

  // Optional: send to API
  fetch("/api/install-analytics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, data, time: Date.now() }),
  }).catch(() => {});
}
