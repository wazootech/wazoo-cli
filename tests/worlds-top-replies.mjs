// Replies in the shape that wazoo-api gives them.
export const ago = (seconds) =>
  new Date(Date.now() - seconds * 1000).toISOString();
export const world = (id, fields) => ({
  id,
  displayName: id,
  region: "auto",
  state: "ACTIVE",
  restorable: false,
  backend: "worlds-api",
  updateTime: "2026-01-02T03:04:05.000Z",
  ...fields,
});
export const usage = (percent, state = "OK", events = []) => ({
  usage: {
    world: "worlds/w",
    total: [{ metric: "QUERIES", quantity: percent }],
    events,
  },
  quota: {
    state,
    usagePercent: percent,
    limits: [
      {
        metric: "QUERIES",
        quantity: percent,
        limitQuantity: 100,
        usagePercent: percent,
      },
    ],
  },
});
// What wazoo-api answers for every world until usage is recorded.
export const NO_USAGE = {
  usage: { world: "worlds/w", total: [], events: [] },
  quota: { state: "OK", usagePercent: 0, limits: [] },
};
