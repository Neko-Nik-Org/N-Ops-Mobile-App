/*
 * Copyright (C) 2026 Neko Nik <nikhil@nekonik.com>
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License version 3
 * as published by the Free Software Foundation.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * version 3 along with this program. If not, see
 * <https://www.gnu.org/licenses/>.
 */

import { Platform, PermissionsAndroid } from 'react-native';
import { getMessaging, getToken, onMessage } from '@react-native-firebase/messaging';
import Clipboard from '@react-native-clipboard/clipboard';
import type { NotificationPrefs } from './prefs';
import type { Session } from './types';
import { api } from './api';
import { handleNopsPushMessage } from './pushDecrypt';

/** Call once at app start: shows a push as a local notification while the app is foregrounded. */
export function watchForegroundPushMessages() {
  if (Platform.OS !== 'android') return () => {};
  return onMessage(getMessaging(), (remoteMessage) => void handleNopsPushMessage(remoteMessage.data ?? {}));
}

// shortcut: Android only (FCM, google-services.json is in place). iOS uses raw APNs via
// @react-native-community/push-notification-ios separately, not wired here yet.
// Logs + copies the token so it can be pasted into nops-pushctl for local testing; the
// real Main API registration call (device keypair + signed RegisterDevice) isn't built yet.
export async function enableNotifications(session: Session, prefs: NotificationPrefs): Promise<boolean> {
  await api.updateNotificationPrefs(session, prefs).catch(() => undefined);
  if (Platform.OS !== 'android') return false;
  // messaging().requestPermission() is iOS-only; on Android it's a no-op that always
  // resolves "granted" (see NativeRNFBTurboMessaging#requestPermission), so Android 13+'s
  // actual runtime permission has to be requested through PermissionsAndroid instead.
  if (Platform.Version >= 33) {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (result !== PermissionsAndroid.RESULTS.GRANTED) return false;
  }
  const token = await getToken(getMessaging());
  Clipboard.setString(token);
  console.log('[push] FCM token (copied to clipboard):', token);
  return true;
}
