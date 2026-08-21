import fs from 'node:fs'

const stl = fs.readFileSync('tmp-diagnose/hammer.stl', 'utf8')
const script = fs.readFileSync('tmp-diagnose/preview-upload-script.js', 'utf8')
const payload = {
  expression: `(${script})(${JSON.stringify(stl)})`,
  awaitPromise: true,
  returnByValue: true,
}
fs.writeFileSync('tmp-diagnose/cdp-payload.json', JSON.stringify(payload))
console.log('payload bytes', JSON.stringify(payload).length)
