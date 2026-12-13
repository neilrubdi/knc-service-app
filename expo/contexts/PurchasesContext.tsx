import { useState, useCallback, useMemo } from 'react';
import createContextHook from '@nkzw/create-context-hook';

// Optional types from react-native-purchases — we guard at runtime since
// the native module is NOT available in Expo Go or Rork cloud preview.
type CustomerInfo = NonNullable<unknown>;
type PurchasesOffering = NonNullable<unknown>;

let PurchasesModule: any = null;
try {
  PurchasesModule = require('react-native-purchases');
} catch {
  // Native module unavailable — the provider will work in a degraded no-op mode
}

const Purchases = PurchasesModule;

type PurchasesState = {
  customerInfo: CustomerInfo | null;
  offering: PurchasesOffering | null;
  isLoaded: boolean;
  isPro: boolean;
};

export const [PurchasesProvider, usePurchases] = createContextHook(() => {
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [isLoaded, setIsLoaded] = useState<boolean>(!Purchases);

  const refresh = useCallback(async () => {
    if (!Purchases) {
      setIsLoaded(true);
      return;
    }
    try {
      const info = await Purchases.default.getCustomerInfo();
      setCustomerInfo(info);

      const offerings = await Purchases.default.getOfferings();
      if (offerings.current) {
        setOffering(offerings.current);
      }
    } catch {
      // Silently handle — RevenueCat may not be configured on web
    } finally {
      setIsLoaded(true);
    }
  }, []);

  const purchase = useCallback(
    async (packageIdentifier: string) => {
      if (!Purchases || !offering) return null;
      const pkg = (offering as any).availablePackages?.find(
        (p: any) => p.identifier === packageIdentifier,
      );
      if (!pkg) return null;
      const result = await Purchases.default.purchasePackage(pkg);
      setCustomerInfo(result.customerInfo);
      return result;
    },
    [offering],
  );

  const restore = useCallback(async () => {
    if (!Purchases) return null;
    const info = await Purchases.default.restorePurchases();
    setCustomerInfo(info);
    return info;
  }, []);

  const isPro = useMemo(
    () =>
      (customerInfo as any)?.entitlements?.active?.['pro'] !== undefined,
    [customerInfo],
  );

  return useMemo(
    () => ({
      customerInfo,
      offering,
      isLoaded,
      isPro,
      refresh,
      purchase,
      restore,
    }),
    [customerInfo, offering, isLoaded, isPro, refresh, purchase, restore],
  );
});

export default usePurchases;
