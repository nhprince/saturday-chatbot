// Local type declarations for Cloudflare Workers
// Based on @cloudflare/workers-types

declare interface KVNamespaceListKey<Metadata, Key extends string = string> {
  name: Key;
  expiration?: number;
  metadata?: Metadata;
}

declare interface KVNamespaceListOptions {
  limit?: number;
  prefix?: string;
  cursor?: string;
}

declare interface KVNamespaceGetOptions<Type> {
  type?: Type;
  cacheTtl?: number;
}

declare interface KVNamespacePutOptions {
  expiration?: number;
  expirationTtl?: number;
  metadata?: any;
}

declare interface KVNamespaceDeleteOptions {}

declare interface KVNamespace<Key extends string = string> {
  get(key: Key, options?: KVNamespaceGetOptions<'text'>): Promise<string | null>;
  get(key: Key, options: KVNamespaceGetOptions<'json'>): Promise<any | null>;
  get(key: Key, options: KVNamespaceGetOptions<'arrayBuffer'>): Promise<ArrayBuffer | null>;
  get(key: Key, options: KVNamespaceGetOptions<'stream'>): Promise<ReadableStream | null>;
  put(key: Key, value: string | ArrayBuffer | ReadableStream, options?: KVNamespacePutOptions): Promise<void>;
  delete(key: Key): Promise<void>;
  list(options?: KVNamespaceListOptions): Promise<KVNamespaceListKey<any>[]>;
}
