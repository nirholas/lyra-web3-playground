// Privy App ID - Get yours at https://console.privy.io
export const PRIVY_APP_ID = import.meta.env.VITE_PRIVY_APP_ID;

// Check if Privy is configured
export const isPrivyConfigured = Boolean(PRIVY_APP_ID && !PRIVY_APP_ID.startsWith('cl'));
