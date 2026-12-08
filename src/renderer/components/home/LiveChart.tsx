import { useEffect, useRef } from 'react'
import { isDocumentHidden } from '@renderer/lib/visibility'
import { PULSE_INTERVAL_MS } from './pulse-feed'

export interface LiveSeries {
  values: number[]
  /** "r g b" triplet. */
  tone: string
  fill?: boolean
  /** Draw as steps (counts) instead of a smooth trace. */
  step?: boolean
}

interface LiveChartProps {
  series: LiveSeries[]
  /** Fixed ceiling; when omitted the chart scales to the data. */
  max?: number
  minMax?: number
  /** Number of one-second slots visible across the width. */
  window?: number
  className?: string
}

const rgb = (tone: string, alpha = 1): string => `rgb(${tone.split(' ').join(' ')} / ${alpha})`

/**
 * An oscilloscope trace that scrolls smoothly between samples and ends in a
 * glowing, pulsing head — the "heartbeat". Draws only while visible.
 */
export function LiveChart({ series, max, minMax = 1, window: slots = 60, className }: LiveChartProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dataRef = useRef({ series, max, minMax, slots, stamp: performance.now() })

  useEffect(() => {
    dataRef.current = { series, max, minMax, slots, stamp: performance.now() }
  }, [series, max, minMax, slots])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    let frame = 0
    let last = 0
    let width = 0
    let height = 0

    const resize = (): void => {
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      const box = canvas.getBoundingClientRect()
      width = Math.max(1, box.width)
      height = Math.max(1, box.height)
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()

    const draw = (now: number): void => {
      frame = window.requestAnimationFrame(draw)
      if (isDocumentHidden() || now - last < 33) return
      last = now
      const { series: lines, max: fixedMax, minMax: floor, slots: count, stamp } = dataRef.current
      context.clearRect(0, 0, width, height)

      // Graticule
      context.lineWidth = 1
      context.strokeStyle = 'rgb(150 210 200 / 0.07)'
      context.beginPath()
      for (let row = 1; row < 4; row += 1) {
        const y = Math.round((height / 4) * row) + 0.5
        context.moveTo(0, y)
        context.lineTo(width, y)
      }
      const offset = Math.max(0, Math.min(1, (now - stamp) / PULSE_INTERVAL_MS))
      const stepX = width / count
      for (let column = 0; column <= count; column += 5) {
        const x = Math.round(width - (column + offset) * stepX) + 0.5
        context.moveTo(x, 0)
        context.lineTo(x, height)
      }
      context.stroke()

      const top = fixedMax ?? Math.max(floor, ...lines.flatMap((line) => line.values.slice(-count)))
      const pad = 6
      const plotHeight = height - pad * 2
      const scrollFraction = Math.max(0, Math.min(1, (now - stamp) / PULSE_INTERVAL_MS))

      for (const line of lines) {
        const values = line.values.slice(-count - 1)
        if (values.length < 2) continue
        const points = values.map((value, index) => ({
          x: width - (values.length - 1 - index + (1 - scrollFraction)) * stepX,
          y: pad + plotHeight - (Math.min(value, top) / top) * plotHeight
        }))
        // Head holds the newest value until the next sample lands.
        const head = points[points.length - 1]
        const trace = (): void => {
          context.beginPath()
          points.forEach((point, index) => {
            if (index === 0) context.moveTo(point.x, point.y)
            else if (line.step) {
              context.lineTo(point.x, points[index - 1].y)
              context.lineTo(point.x, point.y)
            } else {
              const previous = points[index - 1]
              const midX = (previous.x + point.x) / 2
              context.quadraticCurveTo(previous.x, previous.y, midX, (previous.y + point.y) / 2)
              if (index === points.length - 1) context.lineTo(point.x, point.y)
            }
          })
        }
        if (line.fill) {
          trace()
          context.lineTo(head.x, height)
          context.lineTo(points[0].x, height)
          context.closePath()
          const gradient = context.createLinearGradient(0, 0, 0, height)
          gradient.addColorStop(0, rgb(line.tone, 0.32))
          gradient.addColorStop(1, rgb(line.tone, 0))
          context.fillStyle = gradient
          context.fill()
        }
        trace()
        context.lineJoin = 'round'
        context.lineWidth = 1.6
        context.strokeStyle = rgb(line.tone, 0.95)
        context.shadowColor = rgb(line.tone, 0.9)
        context.shadowBlur = 3
        context.stroke()
        context.shadowBlur = 0

        // Pulsing head
        const beat = (now % 1000) / 1000
        context.beginPath()
        context.arc(head.x - 1, head.y, 2.4, 0, Math.PI * 2)
        context.fillStyle = rgb(line.tone, 1)
        context.shadowColor = rgb(line.tone, 1)
        context.shadowBlur = 5
        context.fill()
        context.shadowBlur = 0
        context.beginPath()
        context.arc(head.x - 1, head.y, 3 + beat * 9, 0, Math.PI * 2)
        context.strokeStyle = rgb(line.tone, 0.5 * (1 - beat))
        context.lineWidth = 1
        context.stroke()
      }
    }
    frame = window.requestAnimationFrame(draw)
    return () => {
      window.cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [])

  return <canvas ref={canvasRef} className={className ?? 'live-chart'} aria-hidden />
}
