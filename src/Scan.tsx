import jsQR from 'jsqr'
import { useEffect, useRef, useState } from 'react'

const troubles: Record<string, string> = {
  NotAllowedError: 'We can’t use the camera. Please allow it in your browser and try again.',
  NotFoundError: 'This phone or computer has no camera.',
}

/** Looks through the camera until it sees a code. The pictures never leave this phone. */
export default function Scan({ onRead }: { onRead: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [trouble, setTrouble] = useState('')
  const read = useRef(onRead)
  read.current = onRead

  useEffect(() => {
    let timer = 0, over = false, stream: MediaStream | undefined
    const canvas = document.createElement('canvas')
    const paper = canvas.getContext('2d', { willReadFrequently: true })!
    const look = () => {
      const { videoWidth: w, videoHeight: h } = video.current ?? { videoWidth: 0, videoHeight: 0 }
      if (w) {
        const scale = Math.min(1, 800 / Math.max(w, h))
        canvas.width = Math.round(w * scale)
        canvas.height = Math.round(h * scale)
        paper.drawImage(video.current!, 0, 0, canvas.width, canvas.height)
        const picture = paper.getImageData(0, 0, canvas.width, canvas.height)
        const text = jsQR(picture.data, picture.width, picture.height, { inversionAttempts: 'dontInvert' })?.data
        if (text) { navigator.vibrate?.(80); return read.current(text) }
      }
      timer = window.setTimeout(look, 150)
    }
    async function start() {
      try {
        if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError')
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })
        if (over) return stop()
        video.current!.srcObject = stream
        await video.current!.play()
        look()
      } catch (error) {
        if (!over) setTrouble(troubles[(error as Error).name] ?? 'The camera did not start. Another app may be using it.')
      }
    }
    const stop = () => stream?.getTracks().forEach((track) => track.stop())
    void start()
    return () => { over = true; clearTimeout(timer); stop() }
  }, [])

  return trouble ? <p className="warn" role="alert">{trouble}</p> : <div className="camera"><video ref={video} muted playsInline aria-label="Camera" /></div>
}
