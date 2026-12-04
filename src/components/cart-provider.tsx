"use client";

import { usePathname } from "next/navigation";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { CartState, Product } from "@/lib/types";
import {
  clearSnapshot,
  ensureClientToken,
  readSnapshot,
  storeToken,
  withCartTokenUrl,
  writeSnapshot,
} from "@/features/cart/lib/cart-storage";

type AddableProduct = Pick<Product, "id" | "name" | "imageUrl" | "unit">;

type Toast = {
  id: number;
  name: string;
  imageUrl?: string;
  unit?: string;
  quantity: number;
};

type CartContextValue = {
  cart: CartState | null;
  loading: boolean;
  isOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  add: (product: AddableProduct, quantity?: number) => Promise<void>;
  addMany: (items: Array<{ productId: number; quantity?: number }>, label?: string) => Promise<void>;
  setQuantity: (productId: number, quantity: number) => Promise<void>;
  remove: (productId: number) => Promise<void>;
  applyCoupon: (code: string) => Promise<{ ok: boolean; message: string }>;
  removeCoupon: () => Promise<void>;
  refresh: () => Promise<void>;
  pendingIds: number[];
  isPending: (productId: number) => boolean;
  quantityOf: (productId: number) => number;
  toast: Toast | null;
  dismissToast: () => void;
  pulse: number;
  cartToken: string | null;
  restoreCount: number;
  restoreCart: () => Promise<void>;
  clearCart: () => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartState | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [pendingIds, setPendingIds] = useState<number[]>([]);
  const [toast, setToast] = useState<Toast | null>(null);
  const [pulse, setPulse] = useState(0);
  const [restoreCount, setRestoreCount] = useState(0);
  const tokenRef = useRef<string | null>(null);
  const cartRef = useRef<CartState | null>(null);
  const [cartToken, setCartToken] = useState<string | null>(null);
  const seqRef = useRef(0);
  // Serialises all cart writes so concurrent taps always carry the established
  // token and latest cart lines.
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const activeWritesRef = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const getActiveToken = useCallback((): string => {
    if (!tokenRef.current) {
      tokenRef.current = ensureClientToken();
    }
    return tokenRef.current;
  }, []);

  const cartHeaders = useCallback((withJson = false, explicitToken?: string): HeadersInit => {
    const headers: Record<string, string> = {};
    if (withJson) headers["Content-Type"] = "application/json";
    const active = explicitToken ?? tokenRef.current;
    if (active) headers["x-cart-token"] = active;
    return headers;
  }, []);

  const acceptCart = useCallback((data: { cart?: CartState; cartToken?: string | null } | null) => {
    if (data?.cartToken) {
      tokenRef.current = data.cartToken;
      storeToken(data.cartToken);
      setCartToken(data.cartToken);
    }
    if (!data?.cart) return null;
    cartRef.current = data.cart;
    setCart(data.cart);
    if (data.cart.lines.length) {
      writeSnapshot(data.cart.lines.map((line) => ({ productId: line.productId, quantity: line.quantity })));
      setRestoreCount(0);
    } else {
      setRestoreCount(readSnapshot().length);
    }
    return data.cart;
  }, []);

  const fetchCart = useCallback(async () => {
    // Wait for any queued/in-flight mutation before reading so an iframe focus
    // event fired during a tap never races an add/update.
    await writeQueueRef.current;
    if (activeWritesRef.current > 0) return;

    const seq = ++seqRef.current;
    try {
      const token = getActiveToken();
      setCartToken((prev) => prev ?? token);
      const response = await fetch(withCartTokenUrl("/api/cart", token), {
        cache: "no-store",
        headers: cartHeaders(false, token),
      });
      const data = (await response.json()) as { cart: CartState; cartToken?: string | null };
      if (seq !== seqRef.current || activeWritesRef.current > 0) return;
      acceptCart(data);
    } catch {
      // keep whatever state we have
    } finally {
      setLoading(false);
    }
  }, [acceptCart, cartHeaders, getActiveToken]);

  const routePath = usePathname();
  useEffect(() => { void fetchCart(); }, [routePath, fetchCart]);

  useEffect(() => {
    const initial = getActiveToken();
    setCartToken(initial);
    void fetchCart();
  }, [fetchCart, getActiveToken]);

  // Browsers restore pages from the back/forward cache with stale React state.
  // Revalidate once idle so the cart shown matches the server.
  useEffect(() => {
    const revalidate = () => {
      if (document.visibilityState === "visible" && activeWritesRef.current === 0) {
        void fetchCart();
      }
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void fetchCart();
    };
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", revalidate);
    document.addEventListener("visibilitychange", revalidate);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", revalidate);
      document.removeEventListener("visibilitychange", revalidate);
    };
  }, [fetchCart]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const markPending = useCallback((id: number, active: boolean) => {
    setPendingIds((prev) => (active ? [...new Set([...prev, id])] : prev.filter((item) => item !== id)));
  }, []);

  const showToast = useCallback((next: Omit<Toast, "id">) => {
    setToast({ ...next, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  const mutate = useCallback(
    async (method: "POST" | "PATCH" | "DELETE", body?: Record<string, unknown>, query?: string) => {
      activeWritesRef.current += 1;
      const run = async (): Promise<CartState | null> => {
        try {
          const token = getActiveToken();
          seqRef.current += 1;
          const baseline = (cartRef.current?.lines ?? []).map((line) => ({
            productId: line.productId,
            quantity: line.quantity,
          }));
          const withBody = method === "POST" || method === "PATCH";
          const payload = withBody ? { ...(body ?? {}), cartToken: token, baseline } : undefined;
          const response = await fetch(withCartTokenUrl(`/api/cart${query ?? ""}`, token), {
            method,
            headers: cartHeaders(withBody, token),
            body: payload ? JSON.stringify(payload) : undefined,
            cache: "no-store",
          });
          const data = (await response.json().catch(() => null)) as {
            cart?: CartState;
            cartToken?: string | null;
          } | null;
          const updated = acceptCart(data);
          if (updated) {
            setPulse((value) => value + 1);
            return updated;
          }
          return null;
        } finally {
          activeWritesRef.current = Math.max(0, activeWritesRef.current - 1);
        }
      };

      const queued = writeQueueRef.current.then(run, run);
      writeQueueRef.current = queued.then(
        () => undefined,
        () => undefined,
      );
      return queued;
    },
    [acceptCart, cartHeaders, getActiveToken],
  );

  const add = useCallback(
    async (product: AddableProduct, quantity = 1) => {
      markPending(product.id, true);
      try {
        await mutate("POST", { productId: product.id, quantity });
        showToast({ name: product.name, imageUrl: product.imageUrl, unit: product.unit, quantity });
      } finally {
        markPending(product.id, false);
      }
    },
    [markPending, mutate, showToast],
  );

  const addMany = useCallback(
    async (items: Array<{ productId: number; quantity?: number }>, label?: string) => {
      items.forEach((item) => markPending(item.productId, true));
      try {
        const updated = await mutate("POST", {
          items: items.map((item) => ({ productId: item.productId, quantity: item.quantity ?? 1 })),
        });
        if (updated) {
          showToast({
            name: label ?? "Bundle added to cart",
            quantity: items.length,
          });
        }
      } finally {
        items.forEach((item) => markPending(item.productId, false));
      }
    },
    [markPending, mutate, showToast],
  );

  const setQuantity = useCallback(
    async (productId: number, quantity: number) => {
      markPending(productId, true);
      try {
        await mutate("PATCH", { productId, quantity });
      } finally {
        markPending(productId, false);
      }
    },
    [markPending, mutate],
  );

  const remove = useCallback(
    async (productId: number) => {
      markPending(productId, true);
      try {
        await mutate("DELETE", undefined, `?productId=${productId}`);
      } finally {
        markPending(productId, false);
      }
    },
    [markPending, mutate],
  );

  const applyCoupon = useCallback(
    async (code: string) => {
      const token = getActiveToken();
      seqRef.current += 1;
      const response = await fetch(withCartTokenUrl("/api/cart/coupon", token), {
        method: "POST",
        headers: cartHeaders(true, token),
        body: JSON.stringify({ code, cartToken: token }),
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as {
        cart?: CartState;
        cartToken?: string | null;
      } | null;
      const updated = acceptCart(data);
      if (updated) {
        setPulse((value) => value + 1);
        if (updated.coupon) {
          return { ok: true, message: `${updated.coupon.code} applied — ${updated.coupon.description}` };
        }
        return { ok: false, message: updated.couponError ?? "That code can't be used right now" };
      }
      return { ok: false, message: "Something went wrong. Try again." };
    },
    [acceptCart, cartHeaders, getActiveToken],
  );

  const removeCoupon = useCallback(async () => {
    const token = getActiveToken();
    seqRef.current += 1;
    const response = await fetch(withCartTokenUrl("/api/cart/coupon", token), {
      method: "DELETE",
      cache: "no-store",
      headers: cartHeaders(false, token),
    });
    const data = (await response.json().catch(() => null)) as {
      cart?: CartState;
      cartToken?: string | null;
    } | null;
    acceptCart(data);
    setPulse((value) => value + 1);
  }, [acceptCart, cartHeaders, getActiveToken]);

  const restoreCart = useCallback(async () => {
    const snapshot = readSnapshot();
    if (!snapshot.length) {
      setRestoreCount(0);
      return;
    }
    await mutate("POST", {
      items: snapshot.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    });
    clearSnapshot();
    setRestoreCount(0);
  }, [mutate]);

  const clearCart = useCallback(async () => {
    if (!cartRef.current?.lines.length) return;
    await mutate("DELETE", undefined, "?all=1");
  }, [mutate]);

  const quantityOf = useCallback(
    (productId: number) => cart?.lines.find((line) => line.productId === productId)?.quantity ?? 0,
    [cart],
  );

  const isPending = useCallback((productId: number) => pendingIds.includes(productId), [pendingIds]);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      loading,
      isOpen,
      openCart: () => setIsOpen(true),
      closeCart: () => setIsOpen(false),
      add,
      addMany,
      setQuantity,
      remove,
      applyCoupon,
      removeCoupon,
      refresh: fetchCart,
      pendingIds,
      isPending,
      quantityOf,
      toast,
      dismissToast: () => setToast(null),
      pulse,
      cartToken,
      restoreCount,
      restoreCart,
      clearCart,
    }),
    [
      add,
      addMany,
      applyCoupon,
      cart,
      cartToken,
      fetchCart,
      isOpen,
      isPending,
      loading,
      pendingIds,
      pulse,
      quantityOf,
      remove,
      removeCoupon,
      restoreCart,
      restoreCount,
      clearCart,
      setQuantity,
      toast,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider");
  return context;
}

