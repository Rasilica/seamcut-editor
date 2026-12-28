import { open, type Cuttable } from 'seamcut'
import type { Chosen } from './files.ts'
import { Loudness, note, Pictures, SmallPictures } from './film.ts'
import { canPlay } from './stage.ts'

/** A file that was opened, with everything that shows it. */
export interface Video extends Chosen {
  readonly source: Cuttable
  readonly length: number
  readonly canRetime: boolean
  /** Width divided by height. */
  readonly shape: number
  readonly width: number
  readonly height: number
  /** How long a picture is shown, in seconds. */
  readonly pictureLength: number
  readonly single: Pictures
  readonly pictures: SmallPictures
  readonly loudness: Loudness | null
}

export function closeVideos(videos: readonly Video[]): void {
  for (const { source, pictures } of videos) {
    pictures.close()
    source.input.dispose()
  }
}

/** Null when the browser cannot play the file. */
export async function openVideo(chosen: Chosen, onRead: () => void): Promise<Video | null> {
  const source = await open(chosen.file, { handleUnhandledError: note })
  let result: Video | null = null
  try {
    if (await canPlay(chosen.file)) result = await inspect(source, chosen, onRead)
    return result
  } finally {
    if (!result) source.input.dispose()
  }
}

async function inspect(source: Cuttable, { file, handle, origin }: Chosen, onRead: () => void): Promise<Video> {
  const { video, audio: [sound] } = source
  const length = await video.computeDuration()
  const single = new Pictures(video)
  const width = await video.getDisplayWidth(), height = await video.getDisplayHeight()
  // At SD sizes, WebCodecs and the native player sometimes choose different RGB matrices.
  const { codec, codedWidth, codedHeight, colorSpace } = source.config
  const sdr8 = source.codec.read(source.config.description!).depth === 8 && !await video.hasHighDynamicRange()
  const native = sdr8 && codec.startsWith('avc') && (codedWidth ?? width) < 1280 && (codedHeight ?? height) <= 576 &&
    (!colorSpace?.matrix || colorSpace.matrix === 'bt709')
  return {
    file, handle, origin, source, length, single, width, height, shape: width / height,
    canRetime: sdr8 && await video.canDecode(),
    pictureLength: (await single.at(0)).duration,
    pictures: new SmallPictures(video, length, onRead, native ? file : undefined),
    loudness: sound && (await sound.canDecode()) ? new Loudness(sound, onRead) : null,
  }
}
