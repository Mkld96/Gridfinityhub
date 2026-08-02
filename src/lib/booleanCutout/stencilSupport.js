let stencilBufferSupported = true

export function setStencilBufferSupported(value) {
  stencilBufferSupported = Boolean(value)
}

export function getStencilBufferSupported() {
  return stencilBufferSupported
}

export function resetStencilBufferSupported() {
  stencilBufferSupported = true
}
