import { confirmOwner, ownerCancelled, ownerConfirmed } from '../src/lib/ownerConfirm';

jest.mock('../src/lib/biometrics', () => ({ getBiometricInfo: async () => ({ available: false }), authenticate: jest.fn() }));
jest.mock('../src/lib/pin', () => ({ hasPin: async () => true }));
jest.mock('../src/lib/router', () => ({ router: { push: jest.fn() } }));

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

test('backing out of the PIN confirmation refuses the action; the PIN allows it', async () => {
  const cancelled = confirmOwner('Copy X');
  await tick();
  ownerCancelled();
  expect(await cancelled).toBe(false);
  const confirmed = confirmOwner('Copy X');
  await tick();
  ownerConfirmed();
  expect(await confirmed).toBe(true);
});
