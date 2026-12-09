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

import forge from 'node-forge';
import notifee, { AndroidImportance } from '@notifee/react-native';

// shortcut: this is nops-push's test keypair (N-Ops-Push-API/keys/device.key), the same one
// nops-pushctl used to register "test-real-phone". It lets this build decrypt pushes sent by
// that CLI for local testing. A real device must generate its own keypair and send only the
// public half to the Main API at registration — this private key must never ship to production.
const TEST_DEVICE_PRIVATE_KEY_PEM = `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC9WeOjOIcdAZ+z
a4wDxu3Nbyf12fblDCnvf869X33LoRqg16yN+Cs+kmQPXtiuFRS+OndZ8yraXigA
p0fmZL8NkLQqMbe2ArQzYFscKL0vu9j4KT6QIAfqksMqfKSDm7NDPasvFoaYFQmR
L38+0NfTWCuyTr6CgkQA5EVoanSeZxQZD31bmAE+aiiJcBGSUr+0hliZ99wLcyr5
yoe29Swnmh4NbAjorbzk5jsDwTNVli9auOg0Alfdel+vsdYCnBjWFja2TgAKVEQC
6/f7X7PTbAe0tM4H+qJ6QUrzCYmGj0+tfEhWJjcQq+YqX2ZPy3KTKBxwPfhr97sR
Fufdc5D3AgMBAAECggEAMWJSzPyOvKFySeSoQUnuNpChjuzYiDdqboTaYiiYEfZE
ECP/5I0PlkOu5hVaFNj5rn1oKGUTzZ0V+MmoJm4rJ/oQCxspa0Z8QhQE3yy+3say
2VJEd2lrNyIs1ZVpgMuobsaUMXVCCEMgWiXVnYfxajUKPHhuFnKsEsF2Wru9C5yq
18ZKZtUsaO1kxylMabJEilJg8YomD3VZ2Bl+Lr4T/6vtpqEltHl5IDwpfdf8kqYQ
LFzZLm8sfWBmdhzxtq9hlISLyG998VVWlPeRlYNEKLgy0mZUc9E5Ozl8i/m05SG0
ELuZBgvhMUaMKZpX+aFuvHgjv5vGcz01Lfkp3BQZUQKBgQDajexeguJv5rSZ+8mf
nKnpMkvTmKFba4lH4uudLBdkqTx4z5r7qBF7TcIdb9bPgYnynyODaocdVZZTc9Jp
P4Pk22iCxefkYrGapJ6cFLk7XXqJk3Ef5k9CMVMXgaMXQghii6vvfQeP0bEUJrXW
atd05qTZC1rGpKTcAU4eI/bpZwKBgQDdyxLK5ZDv4q/RRN3gCRrZa6Lx6+0qVrLC
K386spURdoD43789HFFQzeLqc91LJMYInsgmtZI4UDyYn6keoYOSUMBYXEbFEOY7
q3plIh64kFuk1l4zJJo0MUFrHUD1xWP5R5d7VriYHdioczDhjwHPOwveQ3FX6SH2
zjVcdC4R8QKBgEsOkI2Ir5E0jvOO+BhbqjKO9mGNumR2EuhgMwCAQuxr/nuS+KvS
dWZ+Ntr7LK+I0kJDiuO38v0NBppUXX+Ns5MmEsdOhiv2BP6R6HK73z1XBh03SJNm
+fNGkz2wZL05DT4ir4KI0s7+eazs+mfPu3zHNPfhIWS06HUx8Y0CVuqjAoGBANgP
csArAJVfrEzdnJMZ64jwPS0U2tYK3VsgCnJA88yuN5e6R88dXe2sk6g3tNT1/uD4
5Rwod0faih1YM+T+DHElryqkweBJxS9Nrg8FPQ4ous4Kcnu55WqArSzOs7B4WRrG
7j+dzHeLY7s9c9nXeTjKWZZs9uZf2tFWMk9dcl/RAoGACNTs7CuBnrhomE92lhS9
V4t8FdqcCrNSCGOHa50GRos1R5hJUSZzqgjilrBP2rcnclDOu45NM+aVOMSuTrak
0YHxb5y5nJbM5DdyZFBSLip184Qd9kyp17eWQqV7uQy1mFNk2dkcAV82snADkAFH
Ls/gTe3UvuEEFKp+U01x1IM=
-----END PRIVATE KEY-----`;

// Mirrors N-Ops-Push-API's pkg/e2e.Open: version(1) + keyLen(2, BE) + RSA-OAEP(SHA-256)-wrapped
// AES-256 key + 12-byte GCM nonce + GCM ciphertext with its 16-byte tag appended.
function openEnvelope(ciphertextB64: string): string {
  const bytes = forge.util.decode64(ciphertextB64);
  const keyLen = (bytes.charCodeAt(1) << 8) | bytes.charCodeAt(2);
  const wrappedKey = bytes.substring(3, 3 + keyLen);
  const rest = bytes.substring(3 + keyLen);
  const nonce = rest.substring(0, 12);
  const sealed = rest.substring(12);
  const tag = sealed.substring(sealed.length - 16);
  const ciphertext = sealed.substring(0, sealed.length - 16);

  const privateKey = forge.pki.privateKeyFromPem(TEST_DEVICE_PRIVATE_KEY_PEM);
  const aesKey = privateKey.decrypt(wrappedKey, 'RSA-OAEP', {
    md: forge.md.sha256.create(),
    mgf1: { md: forge.md.sha256.create() },
  });

  const decipher = forge.cipher.createDecipher('AES-GCM', aesKey);
  decipher.start({ iv: nonce, tag: forge.util.createBuffer(tag) });
  decipher.update(forge.util.createBuffer(ciphertext));
  if (!decipher.finish()) throw new Error('nops-subject: GCM tag verification failed');
  return forge.util.decodeUtf8(decipher.output.getBytes());
}

const CHANNEL_ID = 'push-test';

async function ensureChannel() {
  await notifee.createChannel({ id: CHANNEL_ID, name: 'Push notifications', importance: AndroidImportance.HIGH });
}

/** Decrypts an incoming nops-push data message and shows it as a local notification. */
export async function handleNopsPushMessage(data: Record<string, string | undefined>) {
  const subject = data['nops-subject'];
  if (!subject) return;
  let body: string;
  try {
    body = openEnvelope(subject);
  } catch (err) {
    body = `(could not decrypt: ${String(err)})`;
  }
  await ensureChannel();
  await notifee.displayNotification({
    title: 'N-Ops',
    body,
    android: { channelId: CHANNEL_ID, pressAction: { id: 'default' } },
  });
}
