import fs from 'node:fs'
import path from 'node:path'

const w = 30
const h = 60
const d = 20
const hw = w / 2
const hh = h / 2
const hd = d / 2
const verts = [
  [-hw, -hh, -hd],
  [hw, -hh, -hd],
  [hw, hh, -hd],
  [-hw, hh, -hd],
  [-hw, -hh, hd],
  [hw, -hh, hd],
  [hw, hh, hd],
  [-hw, hh, hd],
]
const faces = [
  [0, 1, 2],
  [0, 2, 3],
  [4, 6, 5],
  [4, 7, 6],
  [0, 4, 5],
  [0, 5, 1],
  [2, 6, 7],
  [2, 7, 3],
  [0, 3, 7],
  [0, 7, 4],
  [1, 5, 6],
  [1, 6, 2],
]

let stl = 'solid hammer\n'
for (const [a, b, c] of faces) {
  const va = verts[a]
  const vb = verts[b]
  const vc = verts[c]
  const ux = vb[0] - va[0]
  const uy = vb[1] - va[1]
  const uz = vb[2] - va[2]
  const vx = vc[0] - va[0]
  const vy = vc[1] - va[1]
  const vz = vc[2] - va[2]
  const nx = uy * vz - uz * vy
  const ny = uz * vx - ux * vz
  const nz = ux * vy - uy * vx
  stl += `  facet normal ${nx} ${ny} ${nz}\n    outer loop\n`
  for (const v of [va, vb, vc]) {
    stl += `      vertex ${v[0]} ${v[1]} ${v[2]}\n`
  }
  stl += '    endloop\n  endfacet\n'
}
stl += 'endsolid hammer\n'

const out = path.join('tmp-diagnose', 'hammer.stl')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, stl)
console.log(path.resolve(out), fs.statSync(out).size)
