import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** The payment in progress for this cart: which items it covers, so that exactly those leave once it is paid. */
type CartPayment = { donationId: string; itemIds: string[]; onAccount: boolean };

interface CartStore {
  items: any[];
  payment: CartPayment | null;
  savedAt: number;
  setItems: (items: any[]) => void;
  addItem: (item: any) => void;
  removeItem: (id: string) => void;
  clearItems: () => void;
  startPayment: (payment: CartPayment) => void;
  /** A retry pays under a new donation id. */
  movePayment: (fromDonationId: string, toDonationId: string) => void;
  /** Drops the paid items. Returns the ids stored on the donor's account, for the caller to delete. */
  settlePayment: (donationId: string) => string[];
}

const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * A guest's cart lived in memory only, so a refresh, a change of currency (which reloads the page) or
 * a cancelled visit to the bank on a phone emptied it. It is now kept in this browser for a week.
 *
 * Loading is explicit (`skipHydration`, see `loadCart`): the server renders an empty cart, and the
 * first browser render must match it.
 */
export const useCart = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      payment: null,
      savedAt: 0,
      setItems: (items) => set({ items, savedAt: Date.now() }),
      addItem: (item) => set((state) => ({ items: [...state.items, item], savedAt: Date.now() })),
      removeItem: (id) => set((state) => ({ items: state.items.filter((item) => item.id !== id) })),
      clearItems: () => set({ items: [] }),
      startPayment: (payment) => set({ payment }),
      movePayment: (from, to) =>
        set((state) => (state.payment?.donationId === from ? { payment: { ...state.payment, donationId: to } } : {})),
      settlePayment: (donationId) => {
        const { payment, items } = get();
        if (payment?.donationId !== donationId) return [];
        set({ payment: null, items: items.filter((item) => !payment.itemIds.includes(item.id)) });
        return payment.onAccount ? payment.itemIds : [];
      },
    }),
    {
      name: 'gbyd-cart',
      version: 1,
      skipHydration: true,
      // Items with a `userId` belong to a signed-in donor and live on the server.
      partialize: (state) => ({
        items: state.items.filter((item) => item && !item.userId),
        payment: state.payment,
        savedAt: state.savedAt,
      }),
      merge: (saved, current) => {
        const s = saved as Partial<CartStore> | undefined;
        const fresh = !!s?.savedAt && Date.now() - s.savedAt < KEEP_MS;
        const stored = fresh && Array.isArray(s?.items) ? s.items : [];
        const ids = new Set(stored.map((item) => item.id));
        return {
          ...current,
          items: [...stored, ...current.items.filter((item) => !ids.has(item.id))],
          payment: s?.payment ?? current.payment,
          savedAt: s?.savedAt ?? current.savedAt,
        };
      },
    }
  )
);

/** Read the saved cart once per page load. Storage can be blocked; the cart then lives in memory as before. */
export function loadCart(): void {
  try {
    if (!useCart.persist.hasHydrated()) void useCart.persist.rehydrate();
  } catch {
    // in-memory only
  }
}
