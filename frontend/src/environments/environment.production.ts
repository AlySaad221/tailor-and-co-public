// Keep REST calls same-origin via the Vercel rewrite. Socket.IO connects to Railway.
export const environment = {
  production: true,
  apiUrl: '/api/v1',
  socketUrl: 'https://api.example.invalid'
};
