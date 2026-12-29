import axios, {
  AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from "axios";

type RefreshResponse = {
  data: {
    token: string;
  };
};

interface RetryConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const api: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
});

let accessToken: string | null = null;
let isRefreshing = false;
type Pending = {
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
};
let queue: Pending[] = [];

let logoutHandler: (() => void) | null = null;
export const setLogoutHandler = (fn: () => void) => {
  logoutHandler = fn;
};

// expose setter for login
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

// attach token to request headers
api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// response interceptor for handling 401 errors and refreshing tokens
api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const config = error.config as RetryConfig;

    if (error.code === "ERR_CANCELED") {
      return Promise.reject(error);
    }

    // optional safe logging (only real errors)
    if (error.response) {
      console.log("API ERROR:", {
        url: config?.url,
        method: config?.method,
        status: error.response.status,
        data: error.response.data,
      });
    }

    if (!config || !error.response) {
      return Promise.reject(error);
    }

    const is401 = error.response.status === 401;

    const isAuthRoute =
      config.url?.includes("/auth/login") ||
      config.url?.includes("/auth/register") ||
      config.url?.includes("/auth/refresh") ||
      config.url?.includes("/auth/logout");

    const isDeleteRequest = config.method?.toLowerCase() === "delete";

    if (is401 && !config._retry && !isAuthRoute) {
      config._retry = true;

      if (isRefreshing) {
        if (isDeleteRequest) {
          return Promise.reject(error);
        }

        return new Promise((resolve, reject) => {
          queue.push({
            resolve: (token) =>
              resolve(api({
                ...config,
                headers: { ...config.headers, Authorization: `Bearer ${token}` },
              })),
            reject,
          });
        });
      }

      isRefreshing = true;

      try {
        const res = await api.get<RefreshResponse>("/auth/refresh");

        const newToken = res.data.data.token;
        accessToken = newToken;

        queue.forEach(({ resolve }) => resolve(newToken));
        queue = [];

        const retryConfig = {
          ...config,
          headers: {
            ...config.headers,
            Authorization: `Bearer ${newToken}`,
          },
        };

        return api(retryConfig);
      } catch (err) {
        queue.forEach(({ reject }) => reject(err));
        queue = [];
        accessToken = null;

        const status = axios.isAxiosError(err) ? err.response?.status : undefined; // add
        if (status === 401 || status === 403) logoutHandler?.();                   // add

        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;