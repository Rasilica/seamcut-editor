type Span = {from:number; to:number}

// Move the shared boundary without slipping either source relative to its picture.
export function splitAudio(left:Span, right:Span, at:number, delta:number, leftEnd:number, rightEnd:number) {
  const duration = left.to - left.from + delta
  const offset = right.from + delta
  if (!Number.isFinite(delta) || !delta || duration <= 0 || offset < 0 || offset >= right.to ||
      left.to + delta > leftEnd || right.to > rightEnd) return null
  return [{at, offset:left.from, duration}, {at:at+duration, offset, duration:right.to-offset}] as const
}
