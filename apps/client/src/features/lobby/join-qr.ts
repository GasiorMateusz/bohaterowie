import QRCode from 'qrcode'

const quietZone = 4
const svgNamespace = 'http://www.w3.org/2000/svg'

/** Draws the URL as a QR code made of one path, so it stays crisp at any size. */
export function createJoinQr(url: string): SVGSVGElement {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' })
  const size = modules.size + quietZone * 2
  const svg = document.createElementNS(svgNamespace, 'svg')
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`)
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', 'QR code with the address to join the game')

  const path = document.createElementNS(svgNamespace, 'path')
  path.setAttribute('d', darkModulesPath(modules, quietZone))
  svg.append(path)
  return svg
}

function darkModulesPath(
  modules: { size: number; get(x: number, y: number): boolean | number },
  offset: number,
): string {
  const parts: string[] = []
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(x, y)) parts.push(`M${x + offset} ${y + offset}h1v1h-1z`)
    }
  }
  return parts.join('')
}
