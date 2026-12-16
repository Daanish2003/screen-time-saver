import { describe, expect, it } from "vitest";

import { checkHealth, checkSiteVpn, memoryGapStore } from "./health";

describe("checkHealth", () => {
  it("is protected and records nothing while the service is on", () => {
    const store = memoryGapStore();
    const h = checkHealth({ serviceEnabled: true, lastHeartbeat: 1000, now: 5000 }, store);
    expect(h.blockingOff).toBe(false);
    expect(store.list()).toEqual([]);
  });

  it("records an Unprotected gap from the last Heartbeat to when it was noticed", () => {
    const store = memoryGapStore();
    const h = checkHealth({ serviceEnabled: false, lastHeartbeat: 1000, now: 5000 }, store);
    expect(h.blockingOff).toBe(true);
    expect(store.list()).toEqual([{ start: 1000, end: 5000 }]);
  });

  it("extends the same gap on later checks instead of adding another", () => {
    const store = memoryGapStore();
    checkHealth({ serviceEnabled: false, lastHeartbeat: 1000, now: 5000 }, store);
    checkHealth({ serviceEnabled: false, lastHeartbeat: 1000, now: 9000 }, store);
    expect(store.list()).toEqual([{ start: 1000, end: 9000 }]);
  });

  it("records a new gap after the service ran again and went off again", () => {
    const store = memoryGapStore();
    checkHealth({ serviceEnabled: false, lastHeartbeat: 1000, now: 5000 }, store);
    checkHealth({ serviceEnabled: true, lastHeartbeat: 7000, now: 7500 }, store);
    checkHealth({ serviceEnabled: false, lastHeartbeat: 8000, now: 9000 }, store);
    expect(store.list()).toEqual([
      { start: 1000, end: 5000 },
      { start: 8000, end: 9000 },
    ]);
  });

  it("records no gap when the service never ran (no Heartbeat yet) but still warns", () => {
    const store = memoryGapStore();
    const h = checkHealth({ serviceEnabled: false, lastHeartbeat: null, now: 5000 }, store);
    expect(h.blockingOff).toBe(true);
    expect(store.list()).toEqual([]);
  });
});

describe("checkSiteVpn", () => {
  it("records nothing while the VPN runs or the owner never wanted it", () => {
    const store = memoryGapStore();
    expect(checkSiteVpn({ wanted: true, running: true, lastHeartbeat: 1000, now: 5000 }, store).vpnOff).toBe(false);
    expect(checkSiteVpn({ wanted: false, running: false, lastHeartbeat: 1000, now: 5000 }, store).vpnOff).toBe(false);
    expect(store.list()).toEqual([]);
  });

  it("records an Unprotected gap when the VPN the owner turned on is off", () => {
    const store = memoryGapStore();
    const h = checkSiteVpn({ wanted: true, running: false, lastHeartbeat: 1000, now: 5000 }, store);
    expect(h.vpnOff).toBe(true);
    expect(store.list()).toEqual([{ start: 1000, end: 5000 }]);
  });

  it("extends the same gap on later checks", () => {
    const store = memoryGapStore();
    checkSiteVpn({ wanted: true, running: false, lastHeartbeat: 1000, now: 5000 }, store);
    checkSiteVpn({ wanted: true, running: false, lastHeartbeat: 1000, now: 9000 }, store);
    expect(store.list()).toEqual([{ start: 1000, end: 9000 }]);
  });

  it("is off but has no gap to record when the VPN never ran", () => {
    const store = memoryGapStore();
    expect(checkSiteVpn({ wanted: true, running: false, lastHeartbeat: null, now: 5000 }, store).vpnOff).toBe(true);
    expect(store.list()).toEqual([]);
  });
});
