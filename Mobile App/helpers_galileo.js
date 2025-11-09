import { NativeEventEmitter, NativeModules, Platform } from 'react-native'
import Geolocation from '@react-native-community/geolocation'

const { GalileoModule } = NativeModules

// Event emitter for Galileo updates (Android only)
let galileoEmitter = null
let galileoListener = null

if (Platform.OS === 'android' && GalileoModule) {
  galileoEmitter = new NativeEventEmitter(GalileoModule)
}

/**
 * Start listening to Galileo GNSS updates
 * @param {function} callback - Called with Galileo status updates
 * @returns {function} Unsubscribe function
 */
export const startGalileoTracking = (callback) => {
  if (Platform.OS !== 'android' || !GalileoModule) {
    console.warn('GalileoModule is only available on Android')
    return () => {}
  }

  // Start native listener
  GalileoModule.startListening()

  // Subscribe to events
  galileoListener = galileoEmitter.addListener('GalileoStatus', (data) => {
    console.log('[Galileo] Update received:', data)
    callback(data)
  })

  // Return unsubscribe function
  return () => {
    if (galileoListener) {
      galileoListener.remove()
      galileoListener = null
    }
    GalileoModule.stopListening()
  }
}

/**
 * Get current Galileo status (one-time)
 * @returns {Promise<{galileo_used: number, total_satellites: number, accuracy: number, timestamp: number}>}
 */
export const getGalileoStatus = async () => {
  if (Platform.OS !== 'android' || !GalileoModule) {
    console.warn('GalileoModule is only available on Android')
    return null
  }

  try {
    const status = await GalileoModule.getStatus()
    return status
  } catch (error) {
    console.warn('Failed to get Galileo status:', error)
    return null
  }
}

/**
 * Get enhanced location with both standard geolocation and Galileo GNSS data
 * @param {boolean} permissionAlreadyGranted - Set to true if permission was already requested
 * @returns {Promise<{latitude: number, longitude: number, accuracy: number, galileo_used: number, total_satellites: number, timestamp: number}>}
 */
export const getEnhancedLocation = async (permissionAlreadyGranted = false) => {
  try {
    // Request permission first if not already granted (Android only)
    if (Platform.OS === 'android' && !permissionAlreadyGranted) {
      const { PermissionsAndroid } = require('react-native')
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
      )
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        console.warn('[Enhanced Location] Permission denied')
        // Continue anyway - will get location without Galileo data
      } else {
        console.log('[Enhanced Location] Permission granted')
      }
    }

    // Get standard geolocation
    const location = await new Promise((resolve) => {
      Geolocation.getCurrentPosition(
        (position) => resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        }),
        (error) => {
          console.warn('Geolocation error:', error)
          resolve(null)
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 30000 }
      )
    })

    if (!location) {
      return null
    }

    // Get Galileo data (Android only)
    let galileoData = null
    if (Platform.OS === 'android' && GalileoModule) {
      console.log('[Enhanced Location] Starting Galileo tracking...')

      // Start listening briefly to get fresh data
      GalileoModule.startListening()

      // Wait longer for GNSS data to arrive (5 seconds instead of 2)
      await new Promise(resolve => setTimeout(resolve, 5000))

      galileoData = await getGalileoStatus()
      console.log('[Enhanced Location] Galileo data:', galileoData)

      // Stop listening
      GalileoModule.stopListening()
    }

    // Combine data
    const result = {
      latitude: location.latitude,
      longitude: location.longitude,
      accuracy: location.accuracy,
      galileo_used: galileoData?.galileo_used,
      total_satellites: galileoData?.total_satellites,
      timestamp: galileoData?.timestamp,
      constellations: galileoData?.constellations
    }

    console.log('[Enhanced Location] Final result:', result)
    return result
  } catch (error) {
    console.warn('Failed to get enhanced location:', error)
    return null
  }
}
