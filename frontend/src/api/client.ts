const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

export interface RequestOptions extends RequestInit {
    params?: Record<string, string | number | boolean | undefined>;
}

export class ApiClient {
    private baseUrl: string;

    constructor(baseUrl: string = API_BASE_URL) {
        this.baseUrl = baseUrl;
    }

    private getToken(): string | null {
        return localStorage.getItem('cineticket_token');
    }

    async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
        const { params, headers = {}, ...restOptions } = options;

        let url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
        if (params) {
            const searchParams = new URLSearchParams();
            for (const [key, value] of Object.entries(params)) {
                if (value !== undefined) {
                    searchParams.append(key, String(value));
                }
            }
            const query = searchParams.toString();
            if (query) {
                url += `?${query}`;
            }
        }

        const token = this.getToken();
        const requestHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(headers as Record<string, string>),
        };

        try {
            const res = await fetch(url, {
                headers: requestHeaders,
                ...restOptions,
            });

            if (!res.ok) {
                let errorData: any;
                try {
                    errorData = await res.json();
                } catch {
                    errorData = { error: res.statusText || 'An unexpected error occurred' };
                }

                let message = 'An unexpected error occurred';
                let code: string | undefined;

                if (typeof errorData.error === 'string') {
                    message = errorData.error;
                } else if (typeof errorData.error === 'object' && errorData.error !== null) {
                    message = errorData.error.message || 'Request failed';
                    code = errorData.error.code;
                } else if (errorData.message) {
                    message = errorData.message;
                }

                const error: any = new Error(message);
                error.status = res.status;
                error.code = code;
                error.data = errorData;
                throw error;
            }

            if (res.status === 204) {
                return {} as T;
            }

            return await res.json();
        } catch (err: any) {
            if (err.status !== undefined) {
                throw err;
            }
            const networkError: any = new Error('Unable to connect to CineTicket server. Please check that backend is running.');
            networkError.status = 0;
            networkError.code = 'NETWORK_ERROR';
            throw networkError;
        }
    }

    get<T>(endpoint: string, options: RequestOptions = {}) {
        return this.request<T>(endpoint, { ...options, method: 'GET' });
    }

    post<T>(endpoint: string, body?: any, options: RequestOptions = {}) {
        return this.request<T>(endpoint, {
            ...options,
            method: 'POST',
            body: body ? JSON.stringify(body) : undefined,
        });
    }

    put<T>(endpoint: string, body?: any, options: RequestOptions = {}) {
        return this.request<T>(endpoint, {
            ...options,
            method: 'PUT',
            body: body ? JSON.stringify(body) : undefined,
        });
    }

    patch<T>(endpoint: string, body?: any, options: RequestOptions = {}) {
        return this.request<T>(endpoint, {
            ...options,
            method: 'PATCH',
            body: body ? JSON.stringify(body) : undefined,
        });
    }

    delete<T>(endpoint: string, options: RequestOptions = {}) {
        return this.request<T>(endpoint, { ...options, method: 'DELETE' });
    }
}

export const api = new ApiClient();
