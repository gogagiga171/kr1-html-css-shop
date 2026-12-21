import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { request, useResource } from "./api";

const ShopContext = createContext(null);

export function ShopProvider({ children }) {
  const catalog = useResource("/api/products");
  const [cart, setCart] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [account, setAccount] = useState(null);
  const [notifications, setNotifications] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);
  const refreshID = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++refreshID.current;
    try {
      // Establish the guest cookie before other requests that depend on the same visitor.
      const currentCart = await request("/api/cart");
      const [saved, session, badge] = await Promise.all([
        request("/api/favorites"),
        request("/api/auth/me"),
        request("/api/notifications/count"),
      ]);
      if (id !== refreshID.current) return;
      setCart(currentCart);
      setFavorites(saved);
      setAccount(session.account ?? null);
      setNotifications(badge.unread_count ?? 0);
      setError(null);
    } catch (failure) {
      if (id === refreshID.current) setError(failure);
      throw failure;
    } finally {
      if (id === refreshID.current) setReady(true);
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
    return () => {
      refreshID.current++;
    };
  }, [refresh]);

  const updateCart = useCallback(
    async (url, method, data) => {
      const result = await request(url, method, data);
      // Refresh failures must not turn a successfully submitted mutation into a retry.
      await refresh().catch(() => {});
      return result;
    },
    [refresh],
  );

  const value = {
    catalog,
    cart,
    favorites,
    account,
    notifications,
    ready,
    error,
    refresh,
    updateCart,
    setNotifications,
    async toggleFavorite(name) {
      await request("/api/favorites", "POST", { product_name: name });
      await refresh().catch(() => {});
    },
  };
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  return useContext(ShopContext);
}
