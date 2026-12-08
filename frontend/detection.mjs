// Indices MediaPipe des six points de chaque œil.
export const LEFT = [33, 160, 158, 133, 153, 144];
export const RIGHT = [362, 385, 387, 263, 373, 380];

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function eyeAspectRatio(points) {
  const width = distance(points[0], points[3]);
  const height = distance(points[1], points[5]) + distance(points[2], points[4]);
  return height / (2 * width);
}

export function createEyeMonitor() {
  let closedSince = null;
  let alarm = false;
  let blinks = 0;

  function clearClosure() {
    closedSince = null;
    alarm = false;
  }

  function update(value, now, threshold, alarmDelay) {
    const closed = value < threshold;
    if (closed) {
      closedSince ??= now;
      alarm ||= (now - closedSince) / 1000 >= alarmDelay;
    } else {
      if (closedSince !== null && !alarm) blinks++;
      clearClosure();
    }
    const closedFor = closedSince === null ? 0 : (now - closedSince) / 1000;
    return { closed, closedFor, alarm, blinks };
  }

  return { update, clearClosure };
}
