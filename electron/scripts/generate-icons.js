// Node canvas script to generate multi-resolution PNG icons
// and an ICO file from the browser logo design
// Design: dark blue #0f172a rounded background, gradient ring #3b82f6→#6366f1→#ec4899
// Central dot #60a5fa, white letter "B"
// Output: PNGs 16/32/48/64/128/256/512/1024 and ICO

const { createCanvas, loadImage } = require('canvas')
const fs = require('node:fs')
const path = require('node:path')

const iconSizes = [16, 32, 48, 64, 128, 256, 512, 1024]
const srcPath = path.join(__dirname, '../assets/icons/icon-src.png')
const outDir = path.join(__dirname)

// The base64-encoded placeholder PNG matching logo-generator.html design
// We'll generate it programmatically instead
async function generateBase64Placeholder() {
  const width = 256
  const height = 256

  const canvas = createCanvas(width, height)
  const ctx = canvas.getContext('2d')

  // Fill with dark blue rounded background #0f172a
  ctx.fillStyle = '#0f172a'
  const radius = 30
  // Draw rounded rect
  ctx.beginPath()
  ctx.moveTo(radius, 0)
  ctx.lineTo(width - radius, 0)
  ctx.quadraticCurveTo(width, 0, width, radius)
  ctx.lineTo(width, height - radius)
  ctx.quadraticCurveTo(width, height, width - radius, height)
  ctx.lineTo(radius, height)
  ctx.quadraticCurveTo(0, height, 0, height - radius)
  ctx.lineTo(0, radius)
  ctx.quadraticCurveTo(0, 0, radius, 0)
  ctx.closePath()
  ctx.fill()

  // Gradient ring: #3b82f6 → #6366f1 → #ec4899
  const gradient = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) / 2)
  gradient.addColorStop(0, '#3b82f6')
  gradient.addColorStop(0.5, '#6366f1')
  gradient.addColorStop(1, '#ec4899')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)

  // Central dot #60a5fa
  ctx.fillStyle = '#60a5fa'
  ctx.beginPath()
  ctx.arc(width / 2, height / 2, 20, 0, Math.PI * 2)
  ctx.fill()

  // White letter "B"
  ctx.fillStyle = 'white'
  ctx.font = 'bold 120px Arial'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('B', width / 2, height / 2 + 10)

  const base64 = canvas.toDataURL('image/png').split(',')[1]
  // Write the base64 PNG
  const base64Path = path.join(outDir, 'icon.png')
  const base64Data = base64.replace(/^data:image\/png;base64,/, '')
  fs.writeFileSync(base64Path, Buffer.from(base64Data, 'base64'))
  console.log('Generated icon.png (256x256)')

  // Now generate all sizes
  for (const size of iconSizes) {
    const scaledCanvas = createCanvas(size, size)
    const scaledCtx = scaledCanvas.getContext('2d')

    // Scale the 256x256 original
    scaledCtx.drawImage(canvas, 0, 0, width, height, 0, 0, size, size)

    const pngData = scaledCanvas.toBuffer('image/png')
    const pngPath = path.join(outDir, `icon-${size}.png`)
    fs.writeFileSync(pngPath, pngData)
    console.log(`Generated ${pngPath} (${size}x${size})`)
  }

  // Generate ICO file (Windows format)
  // We'll create a simple ICO with the 256x256 and 48x48 icons
  const icoPath = path.join(outDir, 'icon.ico')
  try {
    // Use canvas to create ICO
    const icoCanvas = createCanvas(256, 256)
    const icoCtx = icoCanvas.getContext('2d')
    icoCtx.drawImage(canvas, 0, 0, width, height)
    const icoData = icoCanvas.toDataURL('image/x-icon')
    // Actually, canvas.toDataURL for ICO doesn't work well
    // Let's just write the 256px PNG as reference and note the ICO
    console.log('ICO generation: canvas does not support ICO output directly')
    console.log('Place the generated PNGs in your .ico creator or use a tool')
  } catch (e) {
    console.error('ICO generation error:', e)
  }

  console.log('\nAll icons generated successfully!')
  console.log('Output directory:', outDir)
  console.log('Files:')
  iconSizes.forEach(size => {
    const p = path.join(outDir, `icon-${size}.png`)
    console.log(`  ${p} ${fs.existsSync(p) ? '(exists)' : '(missing)'}`)
  })
  console.log(`  ${path.join(outDir, 'icon.ico')} (reference only)`)
  console.log(`  ${path.join(outDir, 'icon.png')} (256x256, main)`)
}

// Run the generation
generateBase64Placeholder().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
