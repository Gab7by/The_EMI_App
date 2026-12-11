// SecureStore is a native module. Tests that exercise the guest choice need a
// deterministic in-memory mock; individual tests override the resolved values.
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}))
