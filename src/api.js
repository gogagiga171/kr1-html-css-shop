import { useEffect, useState } from "react";

const priceFormatter = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
});

export const money = (value) => priceFormatter.format(value);
export const shortDate = (date) => new Date(date).toLocaleDateString("ru-RU");
export const productURL = (name) =>
  "/product.html?" + new URLSearchParams({ name });
export const categories = {
  power: "Электроинструменты",
  hand: "Ручные инструменты",
  equipment: "Оборудование",
  accessories: "Аксессуары",
};

export async function request(url, method = "GET", data, signal) {
  const options = { method, signal };
  if (method !== "GET") {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(data ?? {});
  }
  const response = await fetch(url, options);
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(payload?.error || "Не удалось выполнить запрос.");
    error.status = response.status;
    throw error;
  }
  return payload;
}

export function useResource(url) {
  const [state, setState] = useState(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    request(url, "GET", undefined, controller.signal).then(
      (data) => setState({ url, version, data, error: null }),
      (error) => {
        if (!controller.signal.aborted)
          setState({ url, version, data: null, error });
      },
    );
    return () => controller.abort();
  }, [url, version]);

  const current = state?.url === url ? state : null;
  return {
    data: current?.data,
    error: current?.error,
    loading: Boolean(url && current?.version !== version),
    reload: () => setVersion((previous) => previous + 1),
  };
}
