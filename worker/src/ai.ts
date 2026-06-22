import type { ChatMessage } from './types';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

const OPENROUTER_MODELS = [
  'deepseek/deepseek-chat-v3-0324:free',
  'moonshotai/moonlight-16b-a3b-instruct:free',
  'google/gemini-2.0-flash-exp:free',
  'openrouter/auto:free',
];

export interface StreamResult {
  stream: ReadableStream;
  modelUsed: string;
}

export async function streamChat(
  messages: ChatMessage[],
  apiKey: string
): Promise<StreamResult> {
  for (const model of OPENROUTER_MODELS) {
    try {
      const response = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://saturday-chatbot.nurulhudaprince18.workers.dev',
          'X-Title': 'Saturday Chatbot',
        },
        body: JSON.stringify({
          model,
          messages,
          stream: true,
          max_tokens: 2048,
          temperature: 0.7,
        }),
      });

      if (response.ok && response.body) {
        return { stream: response.body, modelUsed: model };
      }

      // Log the actual error for debugging
      const errText = await response.text().catch(() => 'unknown');
      console.error(`OpenRouter model ${model} failed: ${response.status} ${errText.slice(0, 200)}`);
    } catch (err: any) {
      console.error(`OpenRouter model ${model} error: ${err?.message || err}`);
    }
  }

  throw new Error('All OpenRouter models failed');
}

/**
 * Parses raw SSE stream from OpenRouter into normalized SSE format.
 * OpenRouter sends: data: {"choices":[{"delta":{"content":"..."}}]}
 * We normalize to: data: {"content":"..."} or data: {"done":true,"model":"..."}
 */
export function parseOpenRouterStream(
  rawStream: ReadableStream,
  modelUsed: string
): ReadableStream {
  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      const reader = rawStream.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let isDone = false;

      try {
        while (!isDone) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || !trimmed.startsWith('data: ')) continue;

            const data = trimmed.slice(6);
            if (data === '[DONE]') {
              isDone = true;
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ done: true, model: modelUsed })}\n\n`)
              );
              break;
            }

            try {
              const parsed = JSON.parse(data);
              const content = parsed.choices?.[0]?.delta?.content;
              if (content) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ content })}\n\n`)
                );
              }
            } catch {
              // Not JSON, skip
            }
          }
        }

        if (!isDone) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ done: true, model: modelUsed })}\n\n`)
          );
        }
        controller.close();
      } catch (err) {
        console.error(`Stream parse error: ${err}`);
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ error: 'Stream interrupted' })}\n\n`)
        );
        controller.close();
      }
    },
  });
}
