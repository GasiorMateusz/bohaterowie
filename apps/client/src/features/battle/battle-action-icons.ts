const svgNamespace = 'http://www.w3.org/2000/svg'

export type BattleActionIcon =
  'wait' | 'defend' | 'retreat' | 'cancel' | 'confirm'

/** Stroke outlines on a 24 by 24 grid; each icon is one path. */
const iconPaths: Record<BattleActionIcon, string> = {
  wait: 'M7 3h10M7 21h10M8 3v3l4 4 4-4V3M8 21v-3l4-4 4 4v3',
  defend: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z',
  retreat: 'M14 4h4v16h-4M10 8l-4 4 4 4M6 12h8',
  cancel: 'M6 6l12 12M18 6L6 18',
  confirm: 'M5 12.5l4.5 4.5L19 7.5',
}

/** Decorative: the button it sits in carries the accessible name. */
export function createBattleActionIcon(icon: BattleActionIcon): SVGSVGElement {
  const svg = document.createElementNS(svgNamespace, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  svg.setAttribute('class', 'action-icon')
  const path = document.createElementNS(svgNamespace, 'path')
  path.setAttribute('d', iconPaths[icon])
  svg.append(path)
  return svg
}
