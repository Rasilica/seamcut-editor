import { ALL_FORMATS, BlobSource, Input } from 'mediabunny'
import { save, SaveFailed } from './save.ts'
import type { Chosen } from './files.ts'

async function streamVP9(file: File, duration: number, ko: boolean) {
  const dialog = document.getElementById('vp9-dialog') as HTMLDialogElement
  const progress = document.getElementById('vp9-progress') as HTMLProgressElement
  const stop = document.getElementById('vp9-stop')!
  if (dialog.open) throw Error(ko ? '이미 변환 중입니다.' : 'Conversion already running.')
  progress.value = 0
  dialog.showModal()
  try {
    const task = save({ file, step: { mode: 'vp9', from: 0, to: duration } }, value => { progress.value = value })
    stop.onclick = dialog.oncancel = task.stop
    return (await task.done)?.file
  } catch (error) {
    if (error instanceof SaveFailed && error.answer.reason === 'space') {
      throw Error(ko ? '60초 초과 또는 1080p 초과 영상 변환에는 브라우저 임시 저장소가 필요합니다. 일반 창에서 여유 공간을 확인해 주세요.'
        : 'Videos over 60 seconds or above 1080p require temporary storage. Check free space in a regular browser window.')
    }
    throw error
  } finally {
    stop.onclick = dialog.oncancel = null
    dialog.close()
  }
}

export async function prepareVP9(chosen: Chosen, tell: (message: string) => void): Promise<Chosen | null> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(chosen.file) })
  const ko = document.documentElement.lang.startsWith('ko')
  try {
    const video = await input.getPrimaryVideoTrack()
    if (!video || await video.getCodec() !== 'vp9') return chosen
    const duration = await input.computeDuration()
    const w = await video.getCodedWidth(), h = await video.getCodedHeight()
    if (!(duration > 0 && Number.isFinite(duration)) || Math.max(w,h) > 3840 || Math.min(w,h) > 2160 ||
        await video.hasHighDynamicRange() || (await input.getVideoTracks()).length !== 1 ||
        (await input.getAudioTracks()).length > 2) {
      throw Error(ko ? 'VP9 변환은 4K UHD 이하 SDR 영상 한 트랙과 음성 최대 두 트랙만 지원합니다.'
        : 'VP9 requires SDR up to 4K UHD, one video, at most two audio tracks.')
    }
    if (!confirm(chosen.file.name + '\n' + (ko
      ? '브라우저에서 VP9을 MP4 편집본으로 변환할까요? 원본은 유지되며 화질이 달라질 수 있습니다. 프로젝트를 다시 열 때 원본이 필요합니다.'
      : 'Convert VP9 to an MP4 editing copy locally? Quality may change. Keep the unchanged original to reopen this project.'))) return null
    const result = await streamVP9(chosen.file, duration, ko)
    if (!result) {
      tell(ko ? '변환을 중지했습니다.' : 'Conversion stopped.')
      return null
    }
    const file = new File([result], chosen.file.name.replace(/\.[^.]+$/, '') + ' (VP9).mp4', { type: 'video/mp4' })
    return { file, handle: chosen.handle, origin: { file: chosen.file, steps: [] } }
  } finally {
    input.dispose()
  }
}
