export function resolveCutoutUpdateHelperText({
  autoCutoutUpdate,
  hasModel,
  cutoutGenerating,
  cutoutRequired = true,
}) {
  if (cutoutGenerating) {
    return 'Generating cutout…'
  }
  if (!cutoutRequired && hasModel) {
    return 'Model is outside the bin — no cutout needed.'
  }
  if (!autoCutoutUpdate && hasModel) {
    return 'Position first, then update the cutout.'
  }
  return 'Turn off before uploading large models.'
}
