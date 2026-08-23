import { io, Socket } from 'socket.io-client';

let socketInstance: Socket | null = null;

export const getSocket = (): Socket => {
    if (!socketInstance) {
        const token = localStorage.getItem('cineticket_token') || '';
        const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

        socketInstance = io(baseUrl, {
            auth: { token },
            autoConnect: false,
            reconnection: true,
            reconnectionAttempts: 10,
            reconnectionDelay: 1000,
            reconnectionDelayMax: 5000,
        });
    }
    return socketInstance;
};

export const disconnectSocket = (): void => {
    if (socketInstance) {
        socketInstance.disconnect();
        socketInstance = null;
    }
};
