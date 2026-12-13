export function redirectSystemPath({
  path,
  initial,
}: { path: string; initial: boolean }) {
  // Let payment-return handle Stripe redirects directly
  if (path === '/payment-return') return '/payment-return';
  return '/';
}
