import type { Env, ChatRequest, ChatMessage } from './types';
import { buildSystemPrompt } from './system-prompt';
import { checkRateLimit } from './rate-limiter';
import { streamChat, parseOpenRouterStream } from './ai';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    // Health check
    if (url.pathname === '/' || url.pathname === '/health') {
      return new Response(
        JSON.stringify({ status: 'ok', name: 'Saturday Chatbot', version: '1.0.0' }),
        { headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
      );
    }

    // Chat endpoint
    if (url.pathname === '/api/chat' && request.method === 'POST') {
      return handleChat(request, env);
    }

    // Chat history endpoint
    if (url.pathname === '/api/history' && request.method === 'GET') {
      return handleHistory(request, env);
    }

    return new Response('Not Found', { status: 404, headers: CORS_HEADERS });
  },
};

async function handleChat(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';

  // Rate limiting
  const rateLimit = await checkRateLimit(env, ip);
  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({
        error: 'Rate limit exceeded. Slow down.',
        retry_after: Math.ceil((rateLimit.resetAt - Date.now()) / 1000),
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(Math.ceil((rateLimit.resetAt - Date.now()) / 1000)),
          ...CORS_HEADERS,
        },
      }
    );
  }

  // Parse request body
  let body: ChatRequest;
  try {
    body = (await request.json()) as ChatRequest;
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON body' }),
      { status: 400, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  if (!body.messages || !Array.isArray(body.messages) || body.messages.length === 0) {
    return new Response(
      JSON.stringify({ error: 'messages array is required' }),
      { status: 400, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  // Build messages with system prompt
  const systemPrompt = buildSystemPrompt();
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...body.messages,
  ];

  // Get API key
  const apiKey = env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: 'AI service not configured' }),
      { status: 500, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  // Stream from OpenRouter
  try {
    const { stream, modelUsed } = await streamChat(messages, apiKey);
    const sseStream = parseOpenRouterStream(stream, modelUsed);

    return new Response(sseStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Model': modelUsed,
        'X-RateLimit-Remaining': String(rateLimit.remaining),
        ...CORS_HEADERS,
      },
    });
  } catch (err: any) {
    console.error(`Chat error: ${err?.message || err}`);
    const encoder = new TextEncoder();
    const errorStream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ error: 'AI service temporarily unavailable. Try again.' })}\n\n`
          )
        );
        controller.close();
      },
    });

    return new Response(errorStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        ...CORS_HEADERS,
      },
    });
  }
}

async function handleHistory(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('session');

  if (!sessionId) {
    return new Response(
      JSON.stringify({ error: 'session parameter required' }),
      { status: 400, headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }

  try {
    const data = await env.CHAT_KV.get(`history:${sessionId}`);
    const messages = data ? JSON.parse(data) : [];
    return new Response(
      JSON.stringify({ messages }),
      { headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  } catch {
    return new Response(
      JSON.stringify({ messages: [] }),
      { headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
    );
  }
}
