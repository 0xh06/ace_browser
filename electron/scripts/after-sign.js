// macOS notarization hook for electron-builder
// Runs after app is signed, before packaging
// Requires: APPLE_ID, APPLE_ID_PASSWORD, APPLE_TEAM_ID env vars

const { notarize } = require('@electron/notarize')

async function afterSign(context) {
  const { electronPlatformName, appOutDir } = context

  // Only notarize on macOS
  if (electronPlatformName !== 'darwin') {
    return
  }

  const appName = context.packager.appInfo.productFilename
  const appPath = `${appOutDir}/${appName}.app`

  // Check for required env vars
  const { APPLE_ID, APPLE_ID_PASSWORD, APPLE_TEAM_ID } = process.env

  if (!APPLE_ID || !APPLE_ID_PASSWORD || !APPLE_TEAM_ID) {
    console.log('Skipping notarization: Missing APPLE_ID, APPLE_ID_PASSWORD, or APPLE_TEAM_ID env vars')
    return
  }

  console.log(`Notarizing ${appPath}...`)

  try {
    await notarize({
      tool: 'notarytool',
      appPath,
      appleId: APPLE_ID,
      appleIdPassword: APPLE_ID_PASSWORD,
      teamId: APPLE_TEAM_ID,
    })
    console.log('Notarization completed successfully')
  } catch (error) {
    console.error('Notarization failed:', error)
    throw error
  }
}

module.exports = afterSign