export interface Env {
  CHAT_KV: KVNamespace;
  OPENROUTER_API_KEY: string;
  WORKER_ENV: string;
  RATE_LIMIT_PER_MINUTE: string;
  RATE_LIMIT_PER_DAY: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  session_id?: string;
}

export interface RateLimitInfo {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}
