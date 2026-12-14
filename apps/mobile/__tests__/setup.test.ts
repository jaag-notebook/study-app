// Placeholder: proves Jest + jest-expo + TypeScript work in CI.
// Replace with real tests once there's logic to test (FSRS scheduling, parsing).
describe('test setup', () => {
  it('runs a TypeScript test', () => {
    const add = (a: number, b: number): number => a + b;
    expect(add(2, 3)).toBe(5);
  });
});
