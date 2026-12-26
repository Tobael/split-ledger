import { config } from 'zod/v4/core';

// Configure Zod before schema construction so its Function probe never runs under CSP.
config({ jitless: true });
