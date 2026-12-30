// How big the window is. Asking the browser right after something has moved makes it lay out the page on the spot, and with a
// name over every spider that was once for each of them in every frame. So it is asked once, before anything moves.
export const pane = {w: 0, h: 0}
export function measure() { pane.w = innerWidth; pane.h = innerHeight }
