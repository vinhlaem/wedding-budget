import axios from "axios";
import type { AxiosError, InternalAxiosRequestConfig } from "axios";
import type {
  ApiResponse,
  BudgetItem,
  BudgetItemInput,
  BudgetCategory,
  AppNotification,
  VendorInput,
  BudgetDefaultPayload,
} from "../types/budget";

// External backend for budget CRUD
const backendApi = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:9000/api",
  headers: { "Content-Type": "application/json" },
});

const backendRoot = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:9000/api").replace(/\/+$/, "").replace(/\/api$/, "");
let refreshPromise: Promise<string> | null = null;

export const getToken = (): string | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("wb:auth");
    if (!raw) return null;
    // wb:auth is stored as JSON { token, user }
    const parsed = JSON.parse(raw);
    const t = parsed?.token;
    return typeof t === "string" ? t : null;
  } catch (e) {
    // invalid JSON or other error — clear invalid item
    try {
      localStorage.removeItem("wb:auth");
    } catch (err) {}
    return null;
  }
};

// Same-origin API routes — required for iOS PWA push compatibility
const localApi = axios.create({
  baseURL: "/api",
  headers: { "Content-Type": "application/json" },
});

backendApi.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers["Authorization"] = `Bearer ${token}`;
  }
  return config;
});

backendApi.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _authRetried?: boolean }) | undefined;
    if (error.response?.status !== 401 || !original || original._authRetried || String(original.url || "").startsWith("/auth/")) {
      return Promise.reject(error);
    }

    original._authRetried = true;
    let refreshToken: string | null = null;
    try {
      const saved = JSON.parse(localStorage.getItem("wb:auth") || "null");
      refreshToken = typeof saved?.refreshToken === "string" ? saved.refreshToken : null;
    } catch {
      refreshToken = null;
    }

    if (!refreshToken) {
      localStorage.removeItem("wb:auth");
      window.dispatchEvent(new Event("wb:auth-expired"));
      return Promise.reject(error);
    }

    try {
      if (!refreshPromise) {
        refreshPromise = axios.post(`${backendRoot}/api/auth/refresh`, { refreshToken })
          .then(({ data }) => {
            const saved = JSON.parse(localStorage.getItem("wb:auth") || "{}");
            const next = { ...saved, token: data.token, refreshToken: data.refreshToken };
            localStorage.setItem("wb:auth", JSON.stringify(next));
            setAuthToken(data.token);
            window.dispatchEvent(new CustomEvent("wb:auth-updated", { detail: next }));
            return data.token as string;
          })
          .finally(() => { refreshPromise = null; });
      }
      const token = await refreshPromise;
      original.headers.set("Authorization", `Bearer ${token}`);
      return backendApi(original);
    } catch (refreshError) {
      localStorage.removeItem("wb:auth");
      setAuthToken(null);
      window.dispatchEvent(new Event("wb:auth-expired"));
      return Promise.reject(refreshError);
    }
  },
);

export const budgetApi = {
  reorder: async (category: BudgetCategory, orderedIds: string[]): Promise<void> => {
    await backendApi.put("/budgets/reorder", { category, orderedIds });
  },
  getFunds: async (): Promise<Record<BudgetCategory, number>> => {
    const { data } = await backendApi.get<ApiResponse<Record<BudgetCategory, number>>>("/budgets/funds");
    return data.data;
  },
  addFunds: async (category: BudgetCategory, amount: number): Promise<void> => {
    await backendApi.post("/budgets/funds", { category, amount });
  },
  getAll: async (category?: BudgetCategory): Promise<BudgetItem[]> => {
    const params = category ? { category } : {};
    const { data } = await backendApi.get<ApiResponse<BudgetItem[]>>(
      "/budgets",
      { params },
    );
    return data.data;
  },

  create: async (item: BudgetItemInput): Promise<BudgetItem> => {
    const { data } = await backendApi.post<ApiResponse<BudgetItem>>(
      "/budgets",
      item,
    );
    return data.data;
  },

  createBulk: async (items: BudgetDefaultPayload[]): Promise<BudgetItem[]> => {
    const { data } = await backendApi.post<ApiResponse<BudgetItem[]>>(
      "/budgets/bulk",
      { budgets: items },
    );
    return data.data;
  },

  update: async (
    id: string,
    item: Partial<BudgetItemInput>,
  ): Promise<BudgetItem> => {
    const { data } = await backendApi.put<ApiResponse<BudgetItem>>(
      `/budgets/${id}`,
      item,
    );
    return data.data;
  },

  delete: async (id: string): Promise<void> => {
    await backendApi.delete(`/budgets/${id}`);
  },

  // ── Vendor sub-resource ──────────────────────────────────────────────────
  addVendor: async (
    budgetId: string,
    vendor: VendorInput,
  ): Promise<BudgetItem> => {
    const { data } = await backendApi.post<ApiResponse<BudgetItem>>(
      `/budgets/${budgetId}/vendors`,
      vendor,
    );
    return data.data;
  },

  updateVendor: async (
    budgetId: string,
    vendorId: string,
    vendor: Partial<VendorInput>,
  ): Promise<BudgetItem> => {
    const { data } = await backendApi.put<ApiResponse<BudgetItem>>(
      `/budgets/${budgetId}/vendors/${vendorId}`,
      vendor,
    );
    return data.data;
  },

  deleteVendor: async (
    budgetId: string,
    vendorId: string,
  ): Promise<BudgetItem> => {
    const { data } = await backendApi.delete<ApiResponse<BudgetItem>>(
      `/budgets/${budgetId}/vendors/${vendorId}`,
    );
    return data.data;
  },

  setDefaultVendor: async (
    budgetId: string,
    vendorId: string,
  ): Promise<BudgetItem> => {
    const { data } = await backendApi.patch<ApiResponse<BudgetItem>>(
      `/budgets/${budgetId}/vendors/${vendorId}/default`,
    );
    return data.data;
  },

  // Workspace share — shares ALL of the current user's budget items
  createShareLink: async (): Promise<{
    link: string;
    token?: string;
  } | null> => {
    const data = await backendApi.post<{ link: string; token?: string }>(
      "/budgets/share",
    );
    return data.data;
  },
};

// Auth helpers for frontend to set auth header after login
export function setAuthToken(token?: string | null) {
  if (token) {
    backendApi.defaults.headers.common["Authorization"] = `Bearer ${token}`;
  } else {
    delete backendApi.defaults.headers.common["Authorization"];
  }
}

// Initialize auth header from localStorage (client only).
// AuthProvider stores `{ token, user }` under 'wb:auth'. If a token exists,
// set it on the axios instance so page reloads keep the session.
try {
  if (typeof window !== "undefined") {
    const raw = localStorage.getItem("wb:auth");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        const t = parsed?.token;
        if (t && typeof t === "string") {
          setAuthToken(t);
        }
      } catch (e) {
        // ignore parse errors
        // clear invalid item to avoid future parse issues
        try {
          localStorage.removeItem("wb:auth");
        } catch (e) {}
      }
    }
  }
} catch (e) {
  // defensive: any error reading localStorage should not break module init
}

export const pushApi = {
  getVapidKey: async (): Promise<string> => {
    const { data } = await localApi.get<ApiResponse<{ publicKey: string }>>(
      "/push/vapid-public-key",
    );
    return data.data.publicKey;
  },
  subscribe: async (subscription: PushSubscriptionJSON): Promise<void> => {
    await localApi.post("/push/subscribe", subscription);
  },
  unsubscribe: async (endpoint: string): Promise<void> => {
    await localApi.delete("/push/unsubscribe", { data: { endpoint } });
  },
};

export const notificationApi = {
  getAll: async (): Promise<{
    notifications: AppNotification[];
    unreadCount: number;
  }> => {
    const { data } =
      await localApi.get<
        ApiResponse<{ notifications: AppNotification[]; unreadCount: number }>
      >("/notifications");
    return data.data;
  },
  markRead: async (id: string): Promise<void> => {
    await localApi.patch(`/notifications/${id}/read`);
  },
  markAllRead: async (): Promise<void> => {
    await localApi.patch("/notifications/read-all");
  },
};
