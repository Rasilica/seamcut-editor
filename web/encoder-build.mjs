import { readFileSync } from 'node:fs'

// Seamcut 0.1.0 stops at the first working encoder, even if it pads the AVC frame differently.
export const encoderBuild = {
  name: 'seamcut-avc-padding',
  setup(build) {
    build.onLoad({ filter: /[\\/]seamcut[\\/]dist[\\/]encode\.js$/ }, ({ path }) => {
      const source = readFileSync(path, 'utf8')
      const match = 'const { encoder, card } = await chooseEncoder(order);'
      if (source.split(match).length !== 2) throw Error('Review AVC encoder fallback in ' + path)
      return { contents: source.replace(match, `
        let { encoder, card } = await chooseEncoder(order);
        if (encoder.avc && order.codec.read(card.record).size !== order.shape.size) {
            const software = { ...encoder, hardwareAcceleration: 'prefer-software' };
            const retry = await encodeCard(software, order.shape.depth, !!order.config.colorSpace?.fullRange).catch(() => null);
            if (retry) {
                encoder = software;
                card = retry;
            }
        }`) }
    })
  }
}
