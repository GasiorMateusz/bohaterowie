import { GestureTracker, type Gesture } from '../features/map/index.js'

const wheelZoomSpeed = 0.0015

/**
 * Reads gestures that start on the map element. The HUD lies in front of it, so
 * a touch that starts there never arrives here. Positions are in CSS pixels.
 */
export function listenForGestures(
  element: HTMLElement,
  handle: (gesture: Gesture) => void,
): void {
  const tracker = new GestureTracker()
  const pointOf = (event: MouseEvent) => {
    const { left, top } = element.getBoundingClientRect()
    return { x: event.clientX - left, y: event.clientY - top }
  }
  const emit = (gesture: Gesture | null) => {
    if (gesture !== null) handle(gesture)
  }

  element.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    // A press on a button is for the button: capturing it would send the click
    // to this element instead, so the button would never fire.
    if (event.target instanceof Element && event.target.closest('button'))
      return
    // A drag continues while the finger is above the HUD.
    element.setPointerCapture(event.pointerId)
    tracker.down(event.pointerId, pointOf(event))
  })
  element.addEventListener('pointermove', (event) =>
    emit(tracker.move(event.pointerId, pointOf(event))),
  )
  element.addEventListener('pointerup', (event) =>
    emit(tracker.up(event.pointerId)),
  )
  element.addEventListener('pointercancel', (event) =>
    tracker.cancel(event.pointerId),
  )
  element.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault()
      const factor = Math.exp(-event.deltaY * wheelZoomSpeed)
      handle({ kind: 'pinch', factor, at: pointOf(event), dx: 0, dy: 0 })
    },
    { passive: false },
  )
}
