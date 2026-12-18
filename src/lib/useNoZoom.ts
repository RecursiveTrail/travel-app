import { useEffect } from 'react'

const LOCKED_VIEWPORT = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'
const DOUBLE_TAP_MS = 300
const INTERACTIVE = 'button, a, input, select, textarea, label, [role="button"]'

/**
 * Blocks pinch-zoom, double-tap zoom and ctrl+wheel zoom while mounted; restores the viewport meta on unmount.
 * iOS Safari ignores `user-scalable=no`, so the gesture/touch listeners do the real work there.
 */
export function useNoZoom() {
  useEffect(() => {
    const existing = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
    const created = !existing
    const meta = existing ?? document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'viewport' }))
    const prevContent = meta.getAttribute('content')
    meta.setAttribute('content', LOCKED_VIEWPORT)

    const block = (e: Event) => {
      if (e.cancelable) e.preventDefault()
    }
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1) block(e)
    }
    let lastTouchEnd = -Infinity
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length > 0 || e.changedTouches.length !== 1) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest(INTERACTIVE)) {
        lastTouchEnd = -Infinity
        return
      }
      if (e.timeStamp - lastTouchEnd < DOUBLE_TAP_MS) {
        block(e)
        lastTouchEnd = -Infinity
      } else {
        lastTouchEnd = e.timeStamp
      }
    }
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) block(e)
    }

    const opts: AddEventListenerOptions = { passive: false }
    document.addEventListener('gesturestart', block, opts)
    document.addEventListener('gesturechange', block, opts)
    document.addEventListener('gestureend', block, opts)
    document.addEventListener('touchmove', onTouchMove, opts)
    document.addEventListener('touchend', onTouchEnd, opts)
    window.addEventListener('wheel', onWheel, opts)

    return () => {
      document.removeEventListener('gesturestart', block)
      document.removeEventListener('gesturechange', block)
      document.removeEventListener('gestureend', block)
      document.removeEventListener('touchmove', onTouchMove)
      document.removeEventListener('touchend', onTouchEnd)
      window.removeEventListener('wheel', onWheel)
      if (created) meta.remove()
      else if (prevContent === null) meta.removeAttribute('content')
      else meta.setAttribute('content', prevContent)
    }
  }, [])
}
